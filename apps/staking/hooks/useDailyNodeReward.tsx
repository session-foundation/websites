'use client';

import { getBlockRewards } from '@/lib/queries/getBlockRewards';
import { useStakingBackendQuery } from '@/lib/staking-api-client';
import { useRewardRateQuery } from '@session/contracts/hooks/RewardRatePool';
import { useTotalNodesQuery } from '@session/contracts/hooks/ServiceNodeRewards';
import { type TokenInfo, useTokenInfos } from '@session/contracts/hooks/StakingTokens';
import { mergeContractReadStatuses } from '@session/contracts/hooks/useContractReadQuery';
import { useMemo } from 'react';
import type { Address } from 'viem';

const BLOCKS_PER_DAY = 720n;

export type DailyNodeReward = { token: Address; info: TokenInfo; amount: bigint };

/**
 * One node's estimated daily reward, per token: what a block pays divided between the nodes, times
 * the 720 blocks of a day. From oxend's block rewards, which include FOLD's fixed emission on top of
 * the pool's payout; from the pool's SESH rate alone with a backend or oxend that lacks them.
 */
export default function useDailyNodeReward() {
  const { totalNodes, status: totalNodesStatus, refetch: refetchTotalNodes } = useTotalNodesQuery();
  const blockRewards = useStakingBackendQuery(getBlockRewards);
  const perBlock = blockRewards.data?.block_rewards?.rewards;
  const legacy = blockRewards.status !== 'pending' && !perBlock;
  const { rewardRate, status: rewardRateStatus, refetch: refetchRewardRate } = useRewardRateQuery();

  const tokens = useMemo(() => Object.keys(perBlock ?? {}) as Array<Address>, [perBlock]);
  const infos = useTokenInfos(tokens);

  const dailyNodeRewards = useMemo<Array<DailyNodeReward> | null>(() => {
    if (!totalNodes) return null;
    if (perBlock) {
      if (infos.some((info) => !info)) return null;
      return tokens.map((token, i) => ({
        token,
        info: infos[i] as TokenInfo,
        amount: (BigInt(perBlock[token] ?? '0') * BLOCKS_PER_DAY) / totalNodes,
      }));
    }
    return null;
  }, [totalNodes, perBlock, tokens, infos]);

  const legacyDailyNodeReward = useMemo(
    () => (legacy && totalNodes && rewardRate ? (rewardRate / totalNodes) * BLOCKS_PER_DAY : null),
    [legacy, totalNodes, rewardRate]
  );

  const status = legacy
    ? mergeContractReadStatuses(totalNodesStatus, rewardRateStatus)
    : dailyNodeRewards
      ? 'success'
      : mergeContractReadStatuses(totalNodesStatus, 'pending');

  const refetch = async () =>
    await Promise.all([refetchTotalNodes(), refetchRewardRate(), blockRewards.refetch()]);

  return { dailyNodeRewards, legacyDailyNodeReward, status, refetch };
}
