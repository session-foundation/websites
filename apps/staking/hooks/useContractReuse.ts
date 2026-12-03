'use client';

import { blockingContract, pickReusableContract, unusableNodeContract } from '@/lib/contract-reuse';
import { getContributionContractBySnKey } from '@/lib/queries/getContributionContractBySnKey';
import { getContributionContractsForWallet } from '@/lib/queries/getContributionContractsForWallet';
import { useStakingBackendQueryWithParams } from '@/lib/staking-api-client';
import { useContributionContractsOnChain } from '@session/contracts/hooks/ContractReuse';
import type { StakingToken } from '@session/contracts/hooks/StakingTokens';
import { useContractReadQuery } from '@session/contracts/hooks/useContractReadQuery';
import { useStakingChainId } from '@session/contracts/hooks/useStakingChainId';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import { useMemo } from 'react';
import { type Address, isAddress } from 'viem';

/**
 * For a multi-contributor registration of `nodePubKey` by `operator` in `stakingToken`: the operator's
 * contract it takes over instead of deploying one (null: deploy), and the other operator's contract
 * that stops it until that operator withdraws or resets it (null: nothing in the way), and the
 * operator's own contract for the node that it can't use (null: none), which the deployment has to
 * leave alone. All are read on chain: the backend's view of a contract can lag a block behind.
 */
export function useContractReuse({
  operator,
  nodePubKey,
  stakingToken,
}: {
  operator?: string;
  nodePubKey: string;
  stakingToken?: StakingToken;
}) {
  const operatorAddress = operator && isAddress(operator) ? operator : undefined;
  const stakingChainId = useStakingChainId();

  const { data: walletData, isLoading: isLoadingWallet } = useStakingBackendQueryWithParams(
    getContributionContractsForWallet,
    { address: operatorAddress ?? '' },
    { enabled: !!operatorAddress }
  );
  const { data: nodeData, isLoading: isLoadingNode } = useStakingBackendQueryWithParams(
    getContributionContractBySnKey,
    { nodePubKey }
  );
  const { data: maxContributors, status: maxContributorsStatus } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'maxContributors',
    chainIdOverride: stakingChainId,
  });

  const nodeContract = nodeData?.contract ?? null;
  const candidates = useMemo(() => {
    const own = (walletData?.contracts ?? [])
      .filter((c) => c.operator_address.toLowerCase() === operatorAddress?.toLowerCase())
      .map((c) => c.address as Address);
    const all = nodeContract ? [...own, nodeContract.address as Address] : own;
    return [...new Set(all.map((a) => a.toLowerCase() as Address))];
  }, [walletData, nodeContract, operatorAddress]);

  const { data: onChain, isLoading: isLoadingOnChain } =
    useContributionContractsOnChain(candidates);

  return useMemo(() => {
    const isLoading =
      isLoadingWallet || isLoadingNode || maxContributorsStatus === 'pending' || isLoadingOnChain;
    if (isLoading || !operatorAddress) {
      return { reusable: null, blocking: null, unusable: null, isLoading };
    }

    const nodeOnChain = onChain?.find((c) => c.address === nodeContract?.address.toLowerCase());
    const blocking = blockingContract({
      nodeContract:
        nodeContract && nodeOnChain?.operator !== undefined && nodeOnChain.status !== undefined
          ? {
              address: nodeContract.address as Address,
              operator_address: nodeOnChain.operator,
              status: nodeOnChain.status,
            }
          : null,
      operator: operatorAddress,
      // A contract from before the upgrade has no `TOKEN()`: if it isn't finalized, it never will be.
      closedByUpgrade:
        !nodeOnChain?.token && nodeOnChain?.status !== CONTRIBUTION_CONTRACT_STATUS.Finalized,
    });

    const registration =
      stakingToken && maxContributors !== undefined
        ? {
            contracts: onChain ?? [],
            operator: operatorAddress,
            token: stakingToken.address,
            stakingRequirement: stakingToken.requirement,
            maxContributors: maxContributors as bigint,
            nodeContract: nodeContract?.address as Address | undefined,
          }
        : null;

    return {
      reusable: registration ? pickReusableContract(registration) : null,
      unusable: registration ? unusableNodeContract(registration) : null,
      blocking,
      isLoading,
    };
  }, [
    isLoadingWallet,
    isLoadingNode,
    maxContributorsStatus,
    isLoadingOnChain,
    onChain,
    nodeContract,
    operatorAddress,
    stakingToken,
    maxContributors,
  ]);
}
