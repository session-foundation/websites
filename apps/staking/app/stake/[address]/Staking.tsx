'use client';

import { ManageStake } from '@/app/stake/[address]/ManageStake';
import { NewStake } from '@/app/stake/[address]/NewStake';
import { StakeInfo, getContributedContributor } from '@/app/stake/[address]/StakeInfo';
import { ActionModuleRowSkeleton } from '@/components/ActionModule';
import { useIsClosedByUpgrade } from '@/components/StakedNode/ClosedByUpgrade';
import { StakingTokenGate, useGatedToken } from '@/components/StakingTokenGate';
import { getReadyContracts } from '@/hooks/parseContracts';
import { useNetworkTakesNewToken } from '@/hooks/useNetworkTakesNewToken';
import { useSeshContractDeadline } from '@/hooks/useSeshContractDeadline';
import { formatDate } from '@/lib/locale-client';
import { getContributionContracts } from '@/lib/queries/getContributionContracts';
import { useStakingBackendSuspenseQuery } from '@/lib/staking-api-client';
import { useUser } from '@/providers/user-provider';
import { useVesting } from '@/providers/vesting-provider';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import {
  STAKING_LANE,
  useContractStakingToken,
  useNodesPastSeshWindow,
} from '@session/contracts/hooks/StakingTokens';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { Loading } from '@session/ui/components/loading';
import { ButtonSkeleton } from '@session/ui/ui/button';
import { type EthereumAddress, isEthereumAddress } from '@session/util-crypto/keys';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';
import { useTranslations } from 'next-intl';
import { type ReactNode, useMemo } from 'react';
import type { Address } from 'viem';

export function getContractAndContributor({
  data,
  address,
  connectedAddress,
}: {
  data: Awaited<ReturnType<typeof getContributionContracts>>['data'];
  address: string;
  connectedAddress?: EthereumAddress;
}) {
  const readyContracts = getReadyContracts(data?.contracts ?? []);

  const foundContract = readyContracts.find(
    (contract) => isEthereumAddress(address) && areEthereumAddressesEqual(contract.address, address)
  );
  if (!foundContract) {
    return {
      contract: null,
      contributor: null,
    };
  }

  const foundContributor = getContributedContributor(foundContract, connectedAddress);

  return {
    contract: foundContract,
    contributor: foundContributor,
  };
}

export function StakingActionModuleTitle({ address }: { address: string }) {
  const dict = useTranslations('actionModules.staking');
  const { data } = useStakingBackendSuspenseQuery(getContributionContracts);

  const { activeAddress } = useUser();

  const { contributor } = useMemo(
    () => getContractAndContributor({ data, address, connectedAddress: activeAddress }),
    [data, address, activeAddress]
  );

  return dict(contributor ? 'titleManageStake' : 'titleNewStake');
}

export default function Staking({ address }: { address: string }) {
  const { data, isLoading, refetch } = useStakingBackendSuspenseQuery(getContributionContracts);
  const dictionary = useTranslations('general');

  const { activeAddress } = useUser();
  const { isLoading: isLoadingVesting } = useVesting();

  const { contract, contributor } = useMemo(
    () => getContractAndContributor({ data, address, connectedAddress: activeAddress }),
    [data, address, activeAddress]
  );

  return isLoading ? (
    <Loading />
  ) : contract ? (
    <ContractTokenGate address={contract.address}>
      {contributor ? (
        <ManageStake contract={contract} refetch={refetch} />
      ) : !isLoadingVesting ? (
        <NewStakeUnlessClosed contract={contract} refetch={refetch} />
      ) : null}
    </ContractTokenGate>
  ) : (
    <span>{dictionary('nodeNotFound')}</span>
  );
}

/** A contract closed by the upgrade can never register its node: it is shown, with nothing to stake. */
function NewStakeUnlessClosed({
  contract,
  refetch,
}: { contract: ContributionContract; refetch: () => void }) {
  const closedByUpgrade = useIsClosedByUpgrade(contract);
  const dictionary = useTranslations('nodeCard.closedByUpgrade');
  const token = useGatedToken();
  const pastSeshWindow = useNodesPastSeshWindow(
    useMemo(
      () =>
        token.lane === STAKING_LANE.SESH
          ? [
              {
                pubkey: contract.service_node_pubkey,
                beneficiary: contract.contributors[0]?.beneficiary_address,
              },
            ]
          : [],
      [token.lane, contract]
    )
  );
  // A contract the upgrade closed is past any window too: its own notice says what to do.
  const seshDeadline = useSeshContractDeadline(contract, token);
  const { networkTakesNewToken } = useNetworkTakesNewToken();
  // The network ignores a stake in the new token made before its upgrade, for good.
  if (token.lane === STAKING_LANE.NEW_TOKEN && networkTakesNewToken === false) {
    return (
      <StakeInfo contract={contract} isSubmitting={false}>
        <div
          className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
          data-testid={SpecialDataTestId.Stake_Awaiting_Network_Upgrade}
        >
          {dictionary('awaitingNetworkUpgrade', { symbol: token.symbol })}
        </div>
      </StakeInfo>
    );
  }
  if (pastSeshWindow.size && !closedByUpgrade) {
    return (
      <StakeInfo contract={contract} isSubmitting={false}>
        <div
          className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
          data-testid={SpecialDataTestId.Sesh_Window_Ended_No_New_Stake}
        >
          {dictionary('seshWindowEnded', { symbol: token.symbol })}
        </div>
      </StakeInfo>
    );
  }
  return closedByUpgrade ? (
    <StakeInfo contract={contract} isSubmitting={false}>
      <div
        className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
        data-testid={SpecialDataTestId.Closed_By_Upgrade_No_New_Stake}
      >
        {dictionary('noNewStake')}
      </div>
    </StakeInfo>
  ) : (
    <>
      {seshDeadline ? (
        <div
          className="mb-4 rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
          data-testid={SpecialDataTestId.Stake_Sesh_Deadline}
        >
          {dictionary('seshDeadline', {
            symbol: token.symbol,
            deadline: formatDate(seshDeadline, { dateStyle: 'long', timeStyle: 'short' }),
          })}
        </div>
      ) : null}
      <NewStake contract={contract} refetch={refetch} />
    </>
  );
}

/** Everything on the page is in the contract's token, so the page waits for it. */
function ContractTokenGate({ address, children }: { address: Address; children: ReactNode }) {
  const { token, isError } = useContractStakingToken(address);
  return (
    <StakingTokenGate token={token} isError={isError} fallback={<NodeStakingFormSkeleton />}>
      {children}
    </StakingTokenGate>
  );
}

export function NodeStakingFormSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <ActionModuleRowSkeleton />
      <ActionModuleRowSkeleton />
      <ActionModuleRowSkeleton />
      <ActionModuleRowSkeleton />
      <ActionModuleRowSkeleton />
      <ActionModuleRowSkeleton />
      <ButtonSkeleton rounded="lg" size="lg" />
    </div>
  );
}
