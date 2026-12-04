import type { BLSPublicKey, Ed25519PublicKey } from '@session/util-crypto/keys';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Address } from 'viem';
import { readContracts } from 'wagmi/actions';
import { ServiceNodeContributionAbi } from '../abis';
import { encodeAddBlsPubKeyArgs } from './ServiceNodeRewards';
import { type ContractWriteQueryProps, useContractWriteQuery } from './useContractWriteQuery';
import { useStakingChainId } from './useStakingChainId';

/** What a contribution contract reads on chain. A field is undefined when its read failed. */
export type ContributionContractOnChain = {
  address: Address;
  operator?: Address;
  status?: number;
  /** Undefined for contracts from before the upgrade: they have no `TOKEN()`. */
  token?: Address;
  stakingRequirement?: bigint;
  maxContributors?: bigint;
};

const READS = ['operator', 'status', 'TOKEN', 'stakingRequirement', 'maxContributors'] as const;

/** Each contract's operator, status, token, staking requirement and contributor limit, in one multicall. */
export function useContributionContractsOnChain(contracts: Array<Address>) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  return useQuery({
    queryKey: ['contributionContractsOnChain', stakingChainId, ...contracts],
    enabled: contracts.length > 0,
    queryFn: async (): Promise<Array<ContributionContractOnChain>> => {
      const results = await readContracts(config, {
        allowFailure: true,
        contracts: contracts.flatMap((address) =>
          READS.map((functionName) => ({
            address,
            abi: ServiceNodeContributionAbi,
            functionName,
            chainId: stakingChainId,
          }))
        ),
      });
      return contracts.map((address, i) => {
        const value = (field: number) => {
          const r = results[i * READS.length + field];
          return r?.status === 'success' ? r.result : undefined;
        };
        const status = value(1);
        return {
          address,
          operator: value(0) as Address | undefined,
          status: status === undefined ? undefined : Number(status),
          token: value(2) as Address | undefined,
          stakingRequirement: value(3) as bigint | undefined,
          maxContributors: value(4) as bigint | undefined,
        };
      });
    },
  });
}

export type UseResetUpdateAndContributeParams = {
  contractAddress: Address | null;
  blsPubKey: BLSPublicKey;
  blsSignature: string;
  nodePubKey: Ed25519PublicKey;
  userSignature: string;
  fee: number;
  reservedContributors: Array<{ addr: Address; amount: bigint }>;
  autoStart: boolean;
  beneficiary: Address;
  amount: bigint;
};

/**
 * Takes over an idle contribution contract of the operator's for a new registration: it resets the
 * contract, sets this node's keys and terms, and makes the operator's contribution, in one transaction.
 * The contract pulls `amount` of its token, so it needs that allowance first.
 */
export function useResetUpdateAndContribute({
  contractAddress,
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee,
  reservedContributors,
  autoStart,
  beneficiary,
  amount,
}: UseResetUpdateAndContributeParams): ContractWriteQueryProps & {
  resetUpdateAndContribute: () => void;
} {
  const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = useMemo(
    () => encodeAddBlsPubKeyArgs({ blsPubKey, blsSignature, nodePubKey, userSignature, fee }),
    [blsPubKey, blsSignature, nodePubKey, userSignature, fee]
  );

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeContribution',
    functionName: 'resetUpdateAndContribute',
    addressOverride: contractAddress,
    args: [
      encodedBlsPubKey,
      encodedBlsSignature,
      encodedNodeParams,
      reservedContributors,
      // The contract takes `manualFinalize`, the inverse of `autoStart`
      !autoStart,
      beneficiary,
      amount,
    ],
  });

  return { resetUpdateAndContribute: simulateAndWriteContract, ...rest };
}
