import { balancesByToken, claimPayout } from '../lib/network-balances';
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
