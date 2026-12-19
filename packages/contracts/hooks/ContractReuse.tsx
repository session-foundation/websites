import type { BLSPublicKey, Ed25519PublicKey } from '@session/util-crypto/keys';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { Address } from 'viem';
import { readContracts } from 'wagmi/actions';
import { ServiceNodeContributionAbi } from '../abis';
import { type Bls381Registration, encodeAddBls381PubKeyArgs } from './ServiceNodeRewards';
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
  /** The keys the contract takes: only a contract from the upgraded factory is ever reused */
  bls381?: Bls381Registration;
  fee: number;
  reservedContributors: Array<{ addr: Address; amount: bigint }>;
  autoStart: boolean;
  beneficiary: Address;
  amount: bigint;
};

/**
 * Takes over an idle contribution contract of the operator's for a new registration: it resets the
 * contract, sets this node's keys and terms, and makes the operator's contribution, in one transaction.
 * The contract pulls `amount` of its token, so it needs that allowance first. Only contracts from the
 * upgraded factory are reused (they have `TOKEN()`, see `pickReusableContract`), and those exist only
 * after the switch to BLS12-381, so the call always takes the BLS12-381 keys.
 */
export function useResetUpdateAndContribute({
  contractAddress,
  nodePubKey,
  bls381,
  fee,
  reservedContributors,
  autoStart,
  beneficiary,
  amount,
}: UseResetUpdateAndContributeParams): ContractWriteQueryProps & {
  resetUpdateAndContribute: () => void;
} {
  const args = useMemo(() => {
    if (!bls381) return undefined;
    const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = encodeAddBls381PubKeyArgs({
      bls381,
      nodePubKey,
      fee,
    });
    return [
      encodedBlsPubKey,
      encodedBlsSignature,
      encodedNodeParams,
      reservedContributors,
      // The contract takes `manualFinalize`, the inverse of `autoStart`
      !autoStart,
      beneficiary,
      amount,
    ] as const;
  }, [bls381, nodePubKey, fee, reservedContributors, autoStart, beneficiary, amount]);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeContribution',
    functionName: 'resetUpdateAndContribute',
    addressOverride: contractAddress,
    args,
    enabled: !!args,
  });

  return { resetUpdateAndContribute: simulateAndWriteContract, ...rest };
}
