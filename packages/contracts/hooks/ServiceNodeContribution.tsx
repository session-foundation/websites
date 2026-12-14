import { useWallet } from '@session/wallet/hooks/useWallet';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { type Address, zeroAddress } from 'viem';
import type { Config } from 'wagmi';
import { readContract } from 'wagmi/actions';
import { ServiceNodeContributionAbi } from '../abis';
import { type ChainId, addresses } from '../constants';
import { readContributionContractToken } from '../contract-token';
import { type ContractWriteQueryProps, useContractWriteQuery } from './useContractWriteQuery';
import { useEstimateContractFee } from './useEstimateContractFee';
import { useStakingChainId } from './useStakingChainId';

export type UseContributeFunds = ContractWriteQueryProps & {
  contributeFunds: (contractAddress?: Address) => void;
};

type UseContributeFundsParams = {
  amount: bigint;
  beneficiary: Address;
  contractAddress?: Address;
};

export function useContributeFunds({
  amount,
  beneficiary,
  contractAddress,
}: UseContributeFundsParams): UseContributeFunds {
  const [contractAddressOverride, setContractAddressOverride] = useState<Address | null>(null);
  const defaultArgs = useMemo(() => {
    return [amount, beneficiary] as const;
  }, [amount, beneficiary]);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeContribution',
    functionName: 'contributeFunds',
    args: defaultArgs,
    addressOverride: contractAddressOverride ?? contractAddress,
  });

  const contributeFunds = (address?: Address) => {
    if (address) {
      setContractAddressOverride(address);
    } else if (!contractAddress) {
      throw new Error('Contract address is not defined');
    }
    return simulateAndWriteContract();
  };

  return {
    contributeFunds,
    ...rest,
  };
}

export function useContributeFundsFeeEstimate({ amount, beneficiary }: UseContributeFundsParams) {
  return useEstimateContractFee({
    contract: 'ServiceNodeContribution',
    functionName: 'contributeFunds',
    args: [amount, beneficiary],
  });
}

export type UseWithdrawContribution = ContractWriteQueryProps & {
  withdrawContribution: (contractAddress?: Address) => void;
};

export type UseWithdrawContributionParams = {
  contractAddress?: Address;
};

export function useWithdrawContribution(
  params?: UseWithdrawContributionParams
): UseWithdrawContribution {
  const [contractAddressOverride, setContractAddressOverride] = useState<Address | null>(null);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeContribution',
    functionName: 'withdrawContribution',
    addressOverride: contractAddressOverride ?? params?.contractAddress,
  });

  const withdrawContribution = (address?: Address) => {
    if (address) {
      setContractAddressOverride(address);
    } else if (!params?.contractAddress) {
      throw new Error('Contract address is not defined');
    }
    return simulateAndWriteContract();
  };

  return {
    withdrawContribution,
    ...rest,
  };
}

export function useWithdrawContributionFeeEstimate() {
  return useEstimateContractFee({
    contract: 'ServiceNodeContribution',
    functionName: 'withdrawContribution',
  });
}

export type UseFinalizeContract = ContractWriteQueryProps & {
  finalizeContract: (contractAddress?: Address) => void;
};

export type UseFinalizeContractParams = {
  contractAddress?: Address;
};

export function useFinalizeContract(params?: UseFinalizeContractParams) {
  const [contractAddressOverride, setContractAddressOverride] = useState<Address | null>(null);
  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeContribution',
    functionName: 'finalize',
    addressOverride: contractAddressOverride ?? params?.contractAddress,
  });

  const finalizeContract = (address?: Address) => {
    if (address) {
      setContractAddressOverride(address);
    } else if (!params?.contractAddress) {
      throw new Error('Contract address is not defined');
    }
    return simulateAndWriteContract();
  };

  return {
    finalizeContract,
    ...rest,
  };
}

/** The upgraded contract's token getter under its former name. */
const LEGACY_TOKEN_GETTER_ABI = [
  {
    type: 'function',
    name: 'SESH',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
  },
] as const;

/** A contribution contract's token, or `null` for one from before the upgrade, which takes SESH. */
export const contributionContractTokenQuery = (
  config: Config,
  chainId: ChainId,
  contractAddress: Address
) =>
  queryOptions({
    queryKey: ['contributionContractToken', chainId, contractAddress.toLowerCase()],
    queryFn: () =>
      readContributionContractToken(
        (functionName) =>
          readContract(config, {
            abi: functionName === 'TOKEN' ? ServiceNodeContributionAbi : LEGACY_TOKEN_GETTER_ABI,
            address: contractAddress,
            functionName,
            chainId,
          }) as Promise<Address>,
        addresses.Token[chainId]
      ),
    // TOKEN is immutable.
    staleTime: Number.POSITIVE_INFINITY,
  });

/**
 * The token a contribution contract takes: `token` is undefined for a contract from before the upgrade
 * (SESH). Nothing is known until `isSettled`; `isError` when the read keeps failing.
 */
export function useContributionContractToken(contractAddress?: Address | null) {
  const { config } = useWallet();
  const chainId = useStakingChainId();
  const { data, status } = useQuery({
    ...contributionContractTokenQuery(config, chainId, contractAddress ?? zeroAddress),
    enabled: !!contractAddress,
  });
  return {
    token: data ?? undefined,
    isSettled: !!contractAddress && status === 'success',
    isError: !!contractAddress && status === 'error',
  };
}
