'use client';

import type { BLSPublicKey, Ed25519PublicKey, EthereumAddress } from '@session/util-crypto/keys';
import { useMemo } from 'react';
import type { Address } from 'viem';
import type { ReadContractData } from 'wagmi/query';
import type { ServiceNodeRewardsAbi } from '../abis';
import {
  encodeBlsPubKey,
  encodeBlsSignature,
  encodeED25519PubKey,
  encodeED25519Signature,
} from '../util';
import { STAKING_LANE } from './StakingTokens';
import {
  type ContractReadQueryProps,
  mergeContractReadStatuses,
  useContractReadQuery,
} from './useContractReadQuery';
import { type ContractWriteQueryProps, useContractWriteQuery } from './useContractWriteQuery';
import { useEstimateContractFee } from './useEstimateContractFee';
import { useStakingChainId } from './useStakingChainId';

export type ClaimRewardsQuery = ContractWriteQueryProps & {
  /** Claim rewards */
  claimRewards: () => void;
};

export function useClaimRewardsQuery({
  vestingContractAddress,
}: {
  vestingContractAddress?: Address;
}): ClaimRewardsQuery {
  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: vestingContractAddress ? 'TokenVestingStaking' : 'ServiceNodeRewards',
    functionName: 'claimRewards',
    addressOverride: vestingContractAddress,
  });

  return {
    claimRewards: simulateAndWriteContract,
    ...rest,
  };
}

export type UpdateRewardsBalanceArgs = {
  address: Address;
  rewards: bigint;
  blsSignature: string;
  excludedSigners: Array<bigint>;
};

export type UpdateRewardsBalanceQuery = ContractWriteQueryProps & {
  /** Update rewards balance */
  updateRewardsBalance: (args?: UpdateRewardsBalanceArgs) => void;
};

export function useUpdateRewardsBalanceQuery(
  // NOTE: default args are required to get the gas estimate
  defaultArgs?: UpdateRewardsBalanceArgs
): UpdateRewardsBalanceQuery {
  const defaultBlsSignature = useMemo(
    () => (defaultArgs?.blsSignature ? encodeBlsSignature(defaultArgs.blsSignature) : null),
    [defaultArgs]
  );

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'updateRewardsBalance',
    ...(defaultArgs && defaultBlsSignature
      ? {
          args: [
            defaultArgs.address,
            defaultArgs.rewards,
            defaultBlsSignature,
            defaultArgs.excludedSigners,
          ],
        }
      : {}),
  });

  const updateRewardsBalance = (args?: UpdateRewardsBalanceArgs) => {
    const _args = args ?? defaultArgs;
    if (!_args) {
      throw new Error('updateRewardsBalance called without args');
    }

    return simulateAndWriteContract([
      _args.address,
      _args.rewards,
      encodeBlsSignature(_args.blsSignature),
      _args.excludedSigners,
    ] as const);
  };

  return {
    updateRewardsBalance,
    ...rest,
  };
}

export type TotalNodesQuery = ContractReadQueryProps & {
  /** The total number of nodes */
  totalNodes: ReadContractData<typeof ServiceNodeRewardsAbi, 'totalNodes', []>;
};

export function useTotalNodesQuery(): TotalNodesQuery {
  const stakingChainId = useStakingChainId();

  const { data: totalNodes, ...rest } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'totalNodes',
    chainIdOverride: stakingChainId,
  });

  return {
    totalNodes,
    ...rest,
  };
}

export type UseAddBLSPubKeyReturn = ContractWriteQueryProps & {
  addBLSPubKey: () => void;
};

export type RegisterNodeContributor = {
  staker: { addr: EthereumAddress; beneficiary: EthereumAddress };
  stakedAmount: bigint;
};

export type UseAddBlsPubKeyParams = {
  blsPubKey: BLSPublicKey;
  blsSignature: string;
  nodePubKey: Ed25519PublicKey;
  userSignature: string;
  fee?: number;
  /** Contributors to the node, requires at least one contributor */
  contributors: Array<RegisterNodeContributor> & { [0]: RegisterNodeContributor };
  /** The token the node stakes */
  lane: STAKING_LANE;
};

const addBLSPublicKeyFunction = (lane?: STAKING_LANE) =>
  lane === STAKING_LANE.NEW_TOKEN ? 'addBLSPublicKeyNewToken' : 'addBLSPublicKey';

export function encodeAddBlsPubKeyArgs({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee,
}: Omit<Required<UseAddBlsPubKeyParams>, 'contributors' | 'lane'>) {
  const encodedBlsPubKey = encodeBlsPubKey(blsPubKey);
  const encodedBlsSignature = encodeBlsSignature(blsSignature);
  const { pubKey } = encodeED25519PubKey(nodePubKey);
  const { sigs0, sigs1 } = encodeED25519Signature(userSignature);

  const encodedNodeParams = {
    serviceNodePubkey: pubKey,
    serviceNodeSignature1: sigs0,
    serviceNodeSignature2: sigs1,
    fee,
  };

  return {
    encodedBlsPubKey,
    encodedBlsSignature,
    encodedNodeParams,
  };
}

export function useAddBLSPubKey({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee = 0,
  contributors,
  lane,
}: UseAddBlsPubKeyParams): UseAddBLSPubKeyReturn {
  const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = useMemo(() => {
    return encodeAddBlsPubKeyArgs({
      blsPubKey,
      blsSignature,
      nodePubKey,
      userSignature,
      fee,
    });
  }, [blsPubKey, blsSignature, nodePubKey, userSignature, fee]);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeRewards',
    functionName: addBLSPublicKeyFunction(lane),
    args: [encodedBlsPubKey, encodedBlsSignature, encodedNodeParams, contributors],
  });

  return {
    addBLSPubKey: simulateAndWriteContract,
    ...rest,
  };
}

export function useAddBlsPubKeyFeeEstimate({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee = 0,
  contributors,
  lane,
}: UseAddBlsPubKeyParams) {
  const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = useMemo(() => {
    return encodeAddBlsPubKeyArgs({
      blsPubKey,
      blsSignature,
      nodePubKey,
      userSignature,
      fee,
    });
  }, [blsPubKey, blsSignature, nodePubKey, userSignature, fee]);

  return useEstimateContractFee({
    contract: 'ServiceNodeRewards',
    functionName: addBLSPublicKeyFunction(lane),
    args: [encodedBlsPubKey, encodedBlsSignature, encodedNodeParams, contributors],
  });
}

export type UseInitiateRemoveBLSPublicKeyReturn = ContractWriteQueryProps & {
  initiateRemoveBLSPublicKey: () => void;
};

export function useInitiateRemoveBLSPublicKey({
  contractId,
  vestingContractAddress,
}: {
  contractId: number;
  vestingContractAddress?: Address;
}): UseInitiateRemoveBLSPublicKeyReturn {
  const defaultArgs = useMemo(() => [BigInt(contractId ?? 0)] as [bigint], [contractId]);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: vestingContractAddress ? 'TokenVestingStaking' : 'ServiceNodeRewards',
    functionName: 'initiateExitBLSPublicKey',
    args: defaultArgs,
    addressOverride: vestingContractAddress,
  });

  return {
    initiateRemoveBLSPublicKey: simulateAndWriteContract,
    ...rest,
  };
}

export type UseRemoveBLSPublicKeyWithSignatureReturn = ContractWriteQueryProps & {
  removeBLSPublicKeyWithSignature: () => void;
};

export function useRemoveBLSPublicKeyWithSignature({
  blsPubKey,
  timestamp,
  blsSignature,
  excludedSigners = [],
}: {
  blsPubKey: string;
  timestamp: number;
  blsSignature: string;
  excludedSigners?: Array<bigint>;
}): UseRemoveBLSPublicKeyWithSignatureReturn {
  const defaultArgs = useMemo(() => {
    const encodedBlsPubKey = encodeBlsPubKey(blsPubKey);
    const encodedBlsSignature = encodeBlsSignature(blsSignature);
    const encodedTimestamp = BigInt(timestamp);

    return [encodedBlsPubKey, encodedTimestamp, encodedBlsSignature, excludedSigners] as const;
  }, [blsPubKey, timestamp, blsSignature, excludedSigners]);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'exitBLSPublicKeyWithSignature',
    args: defaultArgs,
  });

  return {
    removeBLSPublicKeyWithSignature: simulateAndWriteContract,
    ...rest,
  };
}

export function useGetRecipients({ address }: { address: Address }) {
  const { data: recipients, ...rest } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'recipients',
    args: [address],
    enabled: !!address,
  });

  const [rewards, claimed] = useMemo(() => {
    if (!recipients || recipients.length !== 2) return [undefined, undefined];
    return recipients;
  }, [recipients]);

  return {
    rewards,
    claimed,
    ...rest,
  };
}

export function useClaimCycle({ enabled }: { enabled?: boolean }) {
  const { data: claimCycle, ...rest } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'claimCycle',
    enabled,
  });

  return {
    claimCycle,
    ...rest,
  };
}

/**
 * A token's claim limit: the most of it that can be claimed per claim cycle (`limit`), and how much
 * of it was claimed (`claimed`) in the cycle it last counted (`cycle`).
 */
export function useClaimLimits({ token, enabled }: { token?: Address; enabled?: boolean }) {
  const { data, ...rest } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'claimLimits',
    args: token ? [token] : undefined,
    enabled: enabled && !!token,
  });

  const [limit, cycle, claimed] = data ?? [undefined, undefined, undefined];
  return { limit, cycle, claimed, ...rest };
}

/**
 * The claim limit of `token` in the current claim cycle: `claimThreshold`, the most
 * that can be claimed per cycle, and `currentClaimTotal`, how much was claimed in this cycle so far.
 */
export function useClaimCycleDetails({ enabled, token }: { enabled?: boolean; token: Address }) {
  const claimCycleHook = useClaimCycle({ enabled });
  const limitsHook = useClaimLimits({ token, enabled });

  const status = mergeContractReadStatuses(claimCycleHook.status, limitsHook.status);

  const refetch = async () => {
    return await Promise.allSettled([claimCycleHook.refetch(), limitsHook.refetch()]);
  };

  const { claimCycle } = claimCycleHook;
  const { limit, cycle, claimed } = limitsHook;
  // The contract restarts the count when a claim falls in a later cycle than `cycle`.
  const currentCycle =
    claimCycle && claimCycle > 0n ? BigInt(Math.trunc(Date.now() / 1000)) / claimCycle : undefined;
  const currentClaimTotal =
    claimed === undefined || cycle === undefined
      ? undefined
      : currentCycle !== undefined && cycle === currentCycle
        ? claimed
        : 0n;

  return {
    claimThreshold: limit,
    claimCycle,
    currentClaimTotal,
    refetch,
    status,
    enabled,
  };
}
