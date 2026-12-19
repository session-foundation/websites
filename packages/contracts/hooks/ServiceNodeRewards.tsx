'use client';

import type { BLSPublicKey, Ed25519PublicKey, EthereumAddress } from '@session/util-crypto/keys';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Address } from 'viem';
import { readContract, readContracts } from 'wagmi/actions';
import type { ReadContractData } from 'wagmi/query';
import { ServiceNodeRewardsAbi } from '../abis';
import { claimCycleNow } from '../claim-cycle';
import { addresses } from '../constants';
import { readIfImplemented } from '../optional-read';
import {
  encodeBls381PubKey,
  encodeBls381Signature,
  encodeBlsPubKey,
  encodeBlsSignature,
  encodeED25519PubKey,
  encodeED25519Signature,
  encodeRewardsBalances,
} from '../util';
import { STAKING_LANE, useStakingTokens } from './StakingTokens';
import { useChainClockOffset } from './useChainClock';
import {
  type ContractReadQueryProps,
  mergeContractReadStatuses,
  useContractReadQuery,
} from './useContractReadQuery';
import { type ContractWriteQueryProps, useContractWriteQuery } from './useContractWriteQuery';
import { useEstimateContractFee } from './useEstimateContractFee';
import { useStakingChainId } from './useStakingChainId';

/**
 * Whether the rewards contract has switched to BLS12-381 signatures (`bls381Active()`). From then on it
 * takes only BLS12-381 registrations, balance updates and exits, and the factory deploys only contracts
 * with BLS12-381 keys; before it, only the BN254 ones. False for the contract from before the upgrade,
 * which has no such getter. Undefined until read.
 */
export function useBls381Active({ enabled = true }: { enabled?: boolean } = {}) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  const { data, status, refetch } = useQuery({
    queryKey: ['bls381Active', stakingChainId],
    queryFn: async () =>
      !!(await readIfImplemented(() =>
        readContract(config, {
          abi: ServiceNodeRewardsAbi,
          address: addresses.ServiceNodeRewards[stakingChainId],
          functionName: 'bls381Active',
          chainId: stakingChainId,
        })
      )),
    // The switch happens once, during a window the contract is paused for: a page left open across
    // it has to notice it, and never switches back.
    refetchInterval: (query) => (query.state.data ? false : 60_000),
    enabled,
  });
  return { bls381Active: data, status, refetch };
}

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

/** Claims one token's rewards (`claimTokenRewards`), as far as its claim limit and the contract's funds allow. */
export function useClaimTokenRewardsQuery() {
  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'claimTokenRewards',
  });

  return {
    claimTokenRewards: (token: Address) => simulateAndWriteContract([token]),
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

export type UpdateRewardsBalancesArgs = {
  address: Address;
  /** Each token's lifetime amount, in the order the network signed them */
  balances: Array<{ token: Address; amount: bigint }>;
  /** The network's 192-byte BLS12-381 signature, hex */
  blsSignature: string;
  excludedSigners: Array<bigint>;
};

export type UpdateRewardsBalancesQuery = ContractWriteQueryProps & {
  updateRewardsBalances: (args?: UpdateRewardsBalancesArgs) => void;
};

const encodeUpdateRewardsBalancesArgs = (args: UpdateRewardsBalancesArgs) =>
  [
    args.address,
    encodeRewardsBalances(args.balances),
    encodeBls381Signature(args.blsSignature),
    args.excludedSigners,
  ] as const;

/** Submits the network-signed balances of every reward token, after the switch to BLS12-381. */
export function useUpdateRewardsBalancesQuery(
  // NOTE: default args are required to get the gas estimate
  defaultArgs?: UpdateRewardsBalancesArgs
): UpdateRewardsBalancesQuery {
  const defaultEncodedArgs = useMemo(
    () => (defaultArgs ? encodeUpdateRewardsBalancesArgs(defaultArgs) : null),
    [defaultArgs]
  );

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'updateRewardsBalances',
    ...(defaultEncodedArgs ? { args: defaultEncodedArgs } : {}),
  });

  const updateRewardsBalances = (args?: UpdateRewardsBalancesArgs) => {
    const _args = args ?? defaultArgs;
    if (!_args) {
      throw new Error('updateRewardsBalances called without args');
    }
    return simulateAndWriteContract(encodeUpdateRewardsBalancesArgs(_args));
  };

  return {
    updateRewardsBalances,
    ...rest,
  };
}

/** What the rewards contract credits `address` in `token` (`rewards`), and how much of it was paid out. */
export function useRecipientBalances({ address, token }: { address?: Address; token?: Address }) {
  const { data, ...rest } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'recipientBalances',
    args: address && token ? [address, token] : undefined,
    enabled: !!address && !!token,
  });

  const [rewards, claimed] = data ?? [undefined, undefined];
  return { rewards, claimed, ...rest };
}

/**
 * The `token` the rewards contract can pay out: what it holds less what backs stakes. A claim first
 * releases the pool's due payout, so it may pay out more than this.
 */
export function useFreeRewardFunds({ token, enabled }: { token?: Address; enabled?: boolean }) {
  const stakingChainId = useStakingChainId();
  const {
    data: held,
    status: heldStatus,
    refetch: refetchHeld,
  } = useContractReadQuery({
    contract: 'Token',
    functionName: 'balanceOf',
    args: [addresses.ServiceNodeRewards[stakingChainId]],
    chainIdOverride: stakingChainId,
    addressOverride: token ?? null,
    enabled: enabled && !!token,
  });
  const {
    data: staked,
    status: stakedStatus,
    refetch: refetchStaked,
  } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'totalStaked',
    args: token ? [token] : undefined,
    chainIdOverride: stakingChainId,
    enabled: enabled && !!token,
  });

  const free =
    held !== undefined && staked !== undefined ? (held > staked ? held - staked : 0n) : undefined;
  const refetch = () => Promise.allSettled([refetchHeld(), refetchStaked()]);
  return { free, status: mergeContractReadStatuses(heldStatus, stakedStatus), refetch };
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

/**
 * A registration's BLS12-381 keys, which the contracts take after the switch to BLS12-381. Only an
 * oxend from its BLS12-381 release prepares them.
 */
export type Bls381Registration = {
  /** The node's 96-byte BLS12-381 key, hex */
  pubKey: string;
  /** The 192-byte proof of possession of `pubKey`, for the registration's operator, hex */
  signature: string;
  /** The node's Ed25519 signature of its Ed25519 key followed by `pubKey`, hex */
  ed25519Signature: string;
};

export type UseAddBlsPubKeyParams = {
  blsPubKey: BLSPublicKey;
  blsSignature: string;
  nodePubKey: Ed25519PublicKey;
  userSignature: string;
  /** Required after the switch to BLS12-381, when the BN254 keys above are no longer taken */
  bls381?: Bls381Registration;
  fee?: number;
  /** Contributors to the node, requires at least one contributor */
  contributors: Array<RegisterNodeContributor> & { [0]: RegisterNodeContributor };
  /** The token the node stakes */
  lane: STAKING_LANE;
};

const encodeNodeParams = (nodePubKey: string, ed25519Signature: string, fee: number) => {
  const { pubKey } = encodeED25519PubKey(nodePubKey);
  const { sigs0, sigs1 } = encodeED25519Signature(ed25519Signature);
  return {
    serviceNodePubkey: pubKey,
    serviceNodeSignature1: sigs0,
    serviceNodeSignature2: sigs1,
    fee,
  };
};

/** A registration's BN254 keys and node parameters, as the contracts take them before the switch. */
export function encodeAddBlsPubKeyArgs({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee,
}: Pick<
  Required<UseAddBlsPubKeyParams>,
  'blsPubKey' | 'blsSignature' | 'nodePubKey' | 'userSignature' | 'fee'
>) {
  return {
    encodedBlsPubKey: encodeBlsPubKey(blsPubKey),
    encodedBlsSignature: encodeBlsSignature(blsSignature),
    encodedNodeParams: encodeNodeParams(nodePubKey, userSignature, fee),
  };
}

/**
 * A registration's BLS12-381 keys and node parameters, as the contracts take them after the switch:
 * the node's Ed25519 signature is the one over its Ed25519 key and its BLS12-381 key.
 */
export function encodeAddBls381PubKeyArgs({
  bls381,
  nodePubKey,
  fee,
}: {
  bls381: Bls381Registration;
  nodePubKey: string;
  fee: number;
}) {
  return {
    encodedBlsPubKey: encodeBls381PubKey(bls381.pubKey),
    encodedBlsSignature: encodeBls381Signature(bls381.signature),
    encodedNodeParams: encodeNodeParams(nodePubKey, bls381.ed25519Signature, fee),
  };
}

/**
 * The rewards contract call that registers a solo node: `addBLSPublicKey` with the BN254 keys before
 * the switch to BLS12-381, and `addBLSPublicKeySESH` or `addBLSPublicKeyFOLD` with the BLS12-381 keys
 * after it. No arguments after the switch for a registration without BLS12-381 keys.
 */
function useAddBlsPubKeyCall({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  bls381,
  fee = 0,
  contributors,
  lane,
}: UseAddBlsPubKeyParams) {
  const { bls381Active } = useBls381Active();
  return useMemo(() => {
    // Until the switch is read, neither form is known to be the one the contract takes
    if (bls381Active === undefined)
      return { functionName: 'addBLSPublicKey' as const, args: undefined };
    if (bls381Active) {
      const functionName =
        lane === STAKING_LANE.NEW_TOKEN
          ? ('addBLSPublicKeyFOLD' as const)
          : ('addBLSPublicKeySESH' as const);
      if (!bls381) return { functionName, args: undefined };
      const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } =
        encodeAddBls381PubKeyArgs({ bls381, nodePubKey, fee });
      return {
        functionName,
        args: [encodedBlsPubKey, encodedBlsSignature, encodedNodeParams, contributors] as const,
      };
    }
    const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = encodeAddBlsPubKeyArgs({
      blsPubKey,
      blsSignature,
      nodePubKey,
      userSignature,
      fee,
    });
    return {
      functionName: 'addBLSPublicKey' as const,
      args: [encodedBlsPubKey, encodedBlsSignature, encodedNodeParams, contributors] as const,
    };
  }, [
    bls381Active,
    blsPubKey,
    blsSignature,
    nodePubKey,
    userSignature,
    bls381,
    fee,
    contributors,
    lane,
  ]);
}

export function useAddBLSPubKey(params: UseAddBlsPubKeyParams): UseAddBLSPubKeyReturn {
  const { functionName, args } = useAddBlsPubKeyCall(params);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeRewards',
    functionName,
    args,
    enabled: !!args,
  });

  return {
    addBLSPubKey: simulateAndWriteContract,
    ...rest,
  };
}

export function useAddBlsPubKeyFeeEstimate(params: UseAddBlsPubKeyParams) {
  const { functionName, args } = useAddBlsPubKeyCall(params);

  return useEstimateContractFee({
    contract: 'ServiceNodeRewards',
    functionName,
    args,
    enabled: !!args,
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

/**
 * Removes a node from the rewards contract with the network's exit signature. Before the switch to
 * BLS12-381 the signature is BN254 and the node is named by its BN254 key (`blsPubKey`, which the
 * signature's answer carries); after it, the signature is BLS12-381 and the node is named by its
 * Ed25519 key.
 */
export function useRemoveBLSPublicKeyWithSignature({
  blsPubKey,
  nodePubKey,
  timestamp,
  blsSignature,
  excludedSigners = [],
}: {
  /** Only in a BN254 exit signature's answer */
  blsPubKey?: string | null;
  nodePubKey: string;
  timestamp: number;
  blsSignature: string;
  excludedSigners?: Array<bigint>;
}): UseRemoveBLSPublicKeyWithSignatureReturn {
  const defaultArgs = useMemo(() => {
    const encodedTimestamp = BigInt(timestamp);
    return blsPubKey
      ? ([
          encodeBlsPubKey(blsPubKey),
          encodedTimestamp,
          encodeBlsSignature(blsSignature),
          excludedSigners,
        ] as const)
      : ([
          encodeED25519PubKey(nodePubKey).pubKey,
          encodedTimestamp,
          encodeBls381Signature(blsSignature),
          excludedSigners,
        ] as const);
  }, [blsPubKey, nodePubKey, timestamp, blsSignature, excludedSigners]);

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

export function useGetRecipients({ address }: { address: Address | undefined }) {
  const { data: recipients, ...rest } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'recipients',
    args: address ? [address] : undefined,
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

/** The rewards contract's claim limit getters before the upgrade, where `claimLimits` doesn't exist. */
const legacyClaimLimitAbi = [
  {
    type: 'function',
    name: 'claimThreshold',
    inputs: [],
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'currentClaimCycle',
    inputs: [],
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'currentClaimTotal',
    inputs: [],
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
] as const;

/** The claim limit of the rewards contract before the upgrade: it has one, SESH's. */
function useLegacyClaimLimit({ enabled }: { enabled?: boolean }) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  const contract = {
    abi: legacyClaimLimitAbi,
    address: addresses.ServiceNodeRewards[stakingChainId],
    chainId: stakingChainId,
  } as const;
  return useQuery({
    queryKey: ['legacyClaimLimit', stakingChainId],
    queryFn: async () => {
      const [limit, cycle, claimed] = await readContracts(config, {
        allowFailure: false,
        contracts: [
          { ...contract, functionName: 'claimThreshold' },
          { ...contract, functionName: 'currentClaimCycle' },
          { ...contract, functionName: 'currentClaimTotal' },
        ],
      });
      return { limit, cycle, claimed };
    },
    enabled,
  });
}

/**
 * The claim limit of `token` in the current claim cycle: `claimThreshold`, the most
 * that can be claimed per cycle, `currentClaimTotal`, how much was claimed in this cycle so far, and
 * `cycleEndsAt`, when the count restarts, on this computer's clock. Cycles run on the chain's clock.
 * Before the upgrade only SESH has a limit.
 */
export function useClaimCycleDetails({ enabled, token }: { enabled?: boolean; token: Address }) {
  const { sesh, newToken, isLoading: isLoadingTokens } = useStakingTokens();
  const isBeforeUpgrade = !isLoadingTokens && !newToken;
  const isLegacySesh = isBeforeUpgrade && sesh?.address.toLowerCase() === token.toLowerCase();

  const claimCycleHook = useClaimCycle({ enabled });
  const chainOffset = useChainClockOffset({ enabled });
  const limitsHook = useClaimLimits({ token, enabled: enabled && !!newToken });
  const legacyHook = useLegacyClaimLimit({ enabled: enabled && isLegacySesh });

  // Before the upgrade only SESH has a limit. The legacy read is one query whatever the token asked
  // for, so another token must not take its figures.
  const limits = isLoadingTokens
    ? { status: 'pending' as const }
    : !isBeforeUpgrade
      ? { status: limitsHook.status, figures: limitsHook, refetch: limitsHook.refetch }
      : isLegacySesh
        ? { status: legacyHook.status, figures: legacyHook.data, refetch: legacyHook.refetch }
        : { status: 'success' as const };
  const status = mergeContractReadStatuses(claimCycleHook.status, limits.status);

  const refetch = async () => {
    return await Promise.allSettled([claimCycleHook.refetch(), limits.refetch?.()]);
  };

  const { claimCycle } = claimCycleHook;
  const { limit, cycle, claimed } = limits.figures ?? {};
  const { currentClaimTotal, cycleEndsAt } = claimCycleNow({
    claimCycle,
    chainOffset,
    cycle,
    claimed,
    nowSeconds: Math.trunc(Date.now() / 1000),
  });

  return {
    claimThreshold: limit,
    claimCycle,
    currentClaimTotal,
    cycleEndsAt: cycleEndsAt === undefined ? undefined : new Date(cycleEndsAt),
    refetch,
    status,
    enabled,
  };
}
