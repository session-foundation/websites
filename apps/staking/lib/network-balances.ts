import type { BlsRewardsInfo, BlsRewardsResponse } from '@session/staking-api-js/schema';
import { bigIntMin } from '@session/util-crypto/maths';
import type { Address } from 'viem';

/** A wallet's balances in one token, as the rewards contract will see them. */
export const balancesFromRewardsInfo = (rewards: BlsRewardsInfo) => {
  const claimableStakes =
    rewards.lifetime_unlocked_stakes - rewards.lifetime_liquidated_stakes - rewards.claimed_stakes;
  const claimableRewards = rewards.lifetime_rewards - rewards.claimed_rewards;
  return {
    lifetimeRewards: rewards.lifetime_rewards,
    lifetimeStaked: rewards.lifetime_locked_stakes,
    lockedStakes: rewards.locked_stakes,
    timeLockedStakes: rewards.timelocked_stakes,
    claimableRewards,
    claimableStakes,
    unclaimed: claimableRewards + claimableStakes,
  };
};

export type TokenBalances = ReturnType<typeof balancesFromRewardsInfo> & { token: Address };

/**
 * A wallet's balances in each token, SESH first and always there: `rewards_by_token` only has the
 * tokens the wallet has rewards in (none for a wallet that never staked), while `rewards` is SESH's
 * entry, zeroed when it has none. A backend from before the upgrade reports SESH only, in `rewards`.
 */
export const balancesByToken = (
  data: BlsRewardsResponse,
  seshAddress: Address
): Array<TokenBalances> => {
  const seshKey = seshAddress.toLowerCase();
  const others = Object.entries(data.rewards_by_token ?? {})
    .filter(([token]) => token.toLowerCase() !== seshKey)
    .map(([token, rewards]) => ({ ...balancesFromRewardsInfo(rewards), token: token as Address }));
  return [{ ...balancesFromRewardsInfo(data.rewards), token: seshAddress }, ...others];
};

/**
 * What a claim of `token` pays: the least of what is owed, what is left of the token's claim limit in
 * this cycle, and the contract's free funds. Undefined until all three are known.
 */
export const claimPayout = ({
  owed,
  limit,
  claimedThisCycle,
  freeFunds,
}: {
  owed: bigint;
  limit?: bigint;
  claimedThisCycle?: bigint;
  freeFunds?: bigint;
}) => {
  if (limit === undefined || claimedThisCycle === undefined || freeFunds === undefined)
    return undefined;
  const allowed = limit > claimedThisCycle ? limit - claimedThisCycle : 0n;
  return bigIntMin(owed, bigIntMin(allowed, freeFunds));
};

/**
 * What holds a claim below what is owed: the token's claim limit, which resets with the next claim
 * cycle, or the contract's funds. Null when nothing does, or while a bound isn't known.
 */
export const claimCap = ({
  owed,
  limit,
  claimedThisCycle,
  freeFunds,
}: {
  owed: bigint;
  limit?: bigint;
  claimedThisCycle?: bigint;
  freeFunds?: bigint;
}): 'limit' | 'funds' | null => {
  if (limit === undefined || claimedThisCycle === undefined || freeFunds === undefined) return null;
  const allowed = limit > claimedThisCycle ? limit - claimedThisCycle : 0n;
  if (owed <= allowed && owed <= freeFunds) return null;
  return allowed <= freeFunds ? 'limit' : 'funds';
};

/** When the claim cycle after `nowSeconds` starts, in milliseconds. */
export const nextClaimCycleStart = (cycleSeconds: bigint, nowSeconds: number) =>
  Number((BigInt(nowSeconds) / cycleSeconds + 1n) * cycleSeconds) * 1000;
