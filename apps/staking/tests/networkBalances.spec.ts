import { dailyRewardOver24h, dailyRewardsByToken } from '../lib/daily-rewards';
import { balancesByToken, claimCap, claimPayout, nextClaimCycleStart } from '../lib/network-balances';
import type { BlsRewardsResponse } from '@session/staking-api-js/schema';

const SESH = '0x42C2E650D8DBc8B04756417be2445EaD4185EDE5';
const USDC = '0x0D8DC3494421F70A74767bD6BCdc187F141fa4c3';

const rewards = (lifetime: bigint, claimed = 0n) => ({
  address: '0xB0CefD61ddB88176Fb972955341adC6c1d05230e',
  amount: lifetime - claimed,
  lifetime_liquidated_stakes: 0n,
  lifetime_locked_stakes: 0n,
  lifetime_rewards: lifetime,
  lifetime_unlocked_stakes: 0n,
  locked_stakes: 0n,
  timelocked_stakes: 0n,
  claimed_stakes: 0n,
  claimed_rewards: claimed,
});

const response = (extra: Partial<BlsRewardsResponse>) =>
  ({ rewards: rewards(5n), network: {}, t: 0, ...extra }) as BlsRewardsResponse;

describe('balancesByToken', () => {
  it('lists every token, SESH first, with what is left to claim', () => {
    const balances = balancesByToken(
      response({ rewards_by_token: { [USDC]: rewards(7n, 2n), [SESH.toLowerCase()]: rewards(5n) } }),
      SESH
    );
    expect(balances.map(({ token, claimableRewards }) => [token, claimableRewards])).toEqual([
      [SESH, 5n],
      [USDC, 5n],
    ]);
  });

  it('keeps SESH, at zero, for a wallet without SESH rewards', () => {
    const noSesh = { ...rewards(0n), amount: 0n };
    expect(balancesByToken(response({ rewards: noSesh, rewards_by_token: {} }), SESH)).toEqual([
      expect.objectContaining({ token: SESH, lifetimeRewards: 0n, unclaimed: 0n }),
    ]);
    expect(
      balancesByToken(response({ rewards: noSesh, rewards_by_token: { [USDC]: rewards(7n) } }), SESH).map(
        ({ token, unclaimed }) => [token, unclaimed]
      )
    ).toEqual([
      [SESH, 0n],
      [USDC, 7n],
    ]);
  });

  it('takes SESH from `rewards` when the backend has no per-token rewards', () => {
    expect(balancesByToken(response({}), SESH)).toEqual([
      expect.objectContaining({ token: SESH, claimableRewards: 5n, unclaimed: 5n }),
    ]);
  });
});

describe('claimPayout', () => {
  it('pays the least of what is owed, the limit left this cycle and the free funds', () => {
    expect(claimPayout({ owed: 10n, limit: 100n, claimedThisCycle: 0n, freeFunds: 50n })).toBe(10n);
    expect(claimPayout({ owed: 10n, limit: 100n, claimedThisCycle: 95n, freeFunds: 50n })).toBe(5n);
    expect(claimPayout({ owed: 10n, limit: 100n, claimedThisCycle: 0n, freeFunds: 3n })).toBe(3n);
  });

  it('pays nothing once the limit is used up, and is unknown until every bound is', () => {
    expect(claimPayout({ owed: 10n, limit: 100n, claimedThisCycle: 120n, freeFunds: 50n })).toBe(0n);
    expect(claimPayout({ owed: 10n, limit: 100n, claimedThisCycle: 0n })).toBeUndefined();
  });
});

describe('claimCap', () => {
  it('names what holds the claim back, if anything', () => {
    expect(claimCap({ owed: 10n, limit: 100n, claimedThisCycle: 0n, freeFunds: 50n })).toBeNull();
    expect(claimCap({ owed: 10n, limit: 100n, claimedThisCycle: 95n, freeFunds: 50n })).toBe('limit');
    expect(claimCap({ owed: 10n, limit: 100n, claimedThisCycle: 0n, freeFunds: 3n })).toBe('funds');
  });

  it('names the cap on what a partial claim left, from the figures after it', () => {
    // Owed 100 with 60 in the contract: 60 was paid, 40 is left and the contract is empty.
    expect(claimCap({ owed: 40n, limit: 1000n, claimedThisCycle: 60n, freeFunds: 0n })).toBe('funds');
    // Owed 100 with 30 left of the limit: 30 was paid, 70 is left and the limit is used up.
    expect(claimCap({ owed: 70n, limit: 100n, claimedThisCycle: 100n, freeFunds: 500n })).toBe('limit');
  });

  it('names none while a bound is unknown', () => {
    expect(claimCap({ owed: 10n, limit: 100n, claimedThisCycle: 0n })).toBeNull();
  });
});

describe('nextClaimCycleStart', () => {
  it('is the start of the cycle after now', () => {
    expect(nextClaimCycleStart(43_200n, 43_200 * 3 + 5)).toBe(43_200 * 4 * 1000);
  });
});

describe('dailyRewardOver24h', () => {
  const now = 1_000_000;
  const row = (hoursAgo: number, lifetime: bigint) => ({ block: 1, lifetime_rewards: lifetime, timestamp: now - hoursAgo * 3600 });

  it('is the growth across the last 24 hours of snapshots', () => {
    expect(dailyRewardOver24h([row(30, 1n), row(20, 10n), row(1, 25n)], now)).toMatchObject({ amount: 15n });
  });

  it('is nothing with fewer than two snapshots', () => {
    expect(dailyRewardOver24h([row(1, 25n)], now).amount).toBe(0n);
  });
});

describe('dailyRewardsByToken', () => {
  const now = 1_000_000;
  const row = (hoursAgo: number, lifetime: bigint) => ({ block: 1, lifetime_rewards: lifetime, timestamp: now - hoursAgo * 3600 });

  it('lists every token, SESH first', () => {
    const data = { rewards: [row(20, 10n), row(1, 25n)], rewards_by_token: { [USDC]: [row(20, 1n), row(1, 4n)], [SESH.toLowerCase()]: [row(20, 10n), row(1, 25n)] } };
    expect(dailyRewardsByToken(data, SESH, now)).toEqual([
      { token: SESH, amount: 15n },
      { token: USDC, amount: 3n },
    ]);
  });

  it('keeps SESH, at zero, for a wallet without SESH rewards', () => {
    expect(dailyRewardsByToken({ rewards: [], rewards_by_token: {} }, SESH, now)).toEqual([{ token: SESH, amount: 0n }]);
    expect(dailyRewardsByToken({ rewards: [] }, SESH, now)).toEqual([{ token: SESH, amount: 0n }]);
  });
});
