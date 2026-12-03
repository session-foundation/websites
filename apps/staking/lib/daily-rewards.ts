import type { DailyRewardInfo, DailyRewardsResponse } from '@session/staking-api-js/schema';
import type { Address } from 'viem';

/**
 * What a token's lifetime rewards grew by over the last 24 hours of snapshots, and the snapshots'
 * span. Nothing with fewer than two snapshots.
 */
export const dailyRewardOver24h = (rows: Array<DailyRewardInfo>, nowSeconds: number) => {
  const inRange =
    rows.length > 1 ? rows.filter(({ timestamp }) => timestamp >= nowSeconds - 24 * 60 * 60) : [];
  const start = inRange[0];
  const end = inRange[inRange.length - 1];
  if (!start || !end) return { amount: 0n, from: 0, to: 0, inRange };
  return {
    amount: end.lifetime_rewards - start.lifetime_rewards,
    from: start.timestamp,
    to: end.timestamp,
    inRange,
  };
};

/**
 * Each token's rewards over the last 24 hours, SESH first and always there: `rewards_by_token` only
 * has the tokens the wallet has snapshots in, while `rewards` is SESH's, empty when it has none.
 */
export const dailyRewardsByToken = (
  data: Pick<DailyRewardsResponse, 'rewards' | 'rewards_by_token'>,
  seshAddress: Address,
  nowSeconds: number
): Array<{ token: Address; amount: bigint }> => {
  const seshKey = seshAddress.toLowerCase();
  const others = Object.entries(data.rewards_by_token ?? {})
    .filter(([token]) => token.toLowerCase() !== seshKey)
    .map(([token, rows]) => ({
      token: token as Address,
      amount: dailyRewardOver24h(rows, nowSeconds).amount,
    }));
  return [
    { token: seshAddress, amount: dailyRewardOver24h(data.rewards, nowSeconds).amount },
    ...others,
  ];
};
