'use client';

import type { ReadContractData } from 'wagmi/query';
import type { RewardRatePoolAbi } from '../abis';
import { type ContractReadQueryProps, useContractReadQuery } from './useContractReadQuery';
import { useStakingChainId } from './useStakingChainId';

type RewardRate = ReadContractData<typeof RewardRatePoolAbi, 'rewardRate', []>;

export type RewardRateQuery = ContractReadQueryProps & {
  /** The reward rate */
  rewardRate: RewardRate;
};

export function useRewardRateQuery(): RewardRateQuery {
  const stakingChainId = useStakingChainId();

  const { data: rewardRate, ...rest } = useContractReadQuery({
    contract: 'RewardRatePool',
    functionName: 'rewardRate',
    chainIdOverride: stakingChainId,
  });

  return {
    rewardRate,
    ...rest,
  };
}
