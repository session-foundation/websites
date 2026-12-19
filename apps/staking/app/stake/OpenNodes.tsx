'use client';

import {
  getContributedContributor,
  getReservedContributorNonContributed,
} from '@/app/stake/[address]/StakeInfo';
import { ErrorMessage } from '@/components/ErrorMessage';
import { NodesListSkeleton } from '@/components/NodesListModule';
import { OpenNodeCard } from '@/components/OpenNodeCard';
import { useDisplayStatusBar } from '@/components/StatusBar';
import { useNetworkTakesNewToken } from '@/hooks/useNetworkTakesNewToken';
import { useOpenContributorContracts } from '@/hooks/useOpenContributorContracts';
import { PREFERENCE, SESH_CONTRACTS_MIN_BALANCE, SOCIALS, URL } from '@/lib/constants';
import { REMOTE_FEATURE_FLAG } from '@/lib/feature-flags';
import { useRemoteFeatureFlagQuery } from '@/lib/feature-flags-client';
import { externalLink } from '@/lib/locale-defaults';
import { getContributionRangeFromContributors } from '@/lib/maths';
import { useAllowTestingErrorToThrow } from '@/lib/testing';
import { useUser } from '@/providers/user-provider';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import {
  stakingTokenFor,
  useContractsFromBeforeUpgrade,
  useContributionContractTokens,
  useNodesPastSeshWindow,
  useStakingTokens,
  useTokenBalance,
} from '@session/contracts/hooks/StakingTokens';
import { ModuleGridInfoContent } from '@session/ui/components/ModuleGrid';
import { Social } from '@session/ui/components/SocialLinkList';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { type ReactNode, useCallback, useMemo } from 'react';
import { usePreferences } from 'usepref';
import { type Address, parseUnits } from 'viem';

export default function OpenNodes() {
  useAllowTestingErrorToThrow();
  const dictionary = useTranslations('modules.openNodes');
  const { contracts, network, isFetching, refetch, isError, isLoading } =
    useOpenContributorContracts();
  useDisplayStatusBar({ network, isFetching, refetch });
  const {
    stakes: { hiddenContractsWithStakes, awaitingOperatorContracts },
    activeAddress,
  } = useUser();

  const { enabled: isStakingDisabled } = useRemoteFeatureFlagQuery(
    REMOTE_FEATURE_FLAG.DISABLE_NODE_STAKING_MULTI
  );

  const { getItem } = usePreferences();
  const showAwaitingOperator = getItem<boolean>(PREFERENCE.OPEN_NODES_SHOW_AWAITING_OPERATOR);

  const openContractNodeKeys = useMemo(() => {
    return new Set(contracts.map(({ service_node_pubkey }) => service_node_pubkey));
  }, [contracts]);

  const hiddenContractsToShow = useMemo(
    () =>
      hiddenContractsWithStakes.filter(
        ({ service_node_pubkey }) => !openContractNodeKeys.has(service_node_pubkey)
      ),
    [hiddenContractsWithStakes, openContractNodeKeys]
  );

  const fromBeforeUpgrade = useContractsFromBeforeUpgrade(
    useMemo(
      () =>
        [...contracts, ...hiddenContractsWithStakes, ...awaitingOperatorContracts].map(
          ({ address }) => address as Address
        ),
      [contracts, hiddenContractsWithStakes, awaitingOperatorContracts]
    )
  );
  // A contract from before the upgrade can never register its node: it is not open any more.
  const isOpen = useCallback(
    ({ address }: { address: string }) => !fromBeforeUpgrade.has(address.toLowerCase()),
    [fromBeforeUpgrade]
  );

  const stakingTokens = useStakingTokens();
  const { networkTakesNewToken } = useNetworkTakesNewToken();
  const contractTokens = useContributionContractTokens(
    useMemo(() => contracts.map(({ address }) => address as Address), [contracts])
  );
  const pastSeshWindow = useNodesPastSeshWindow(
    useMemo(
      () =>
        contracts.map((contract) => ({
          pubkey: contract.service_node_pubkey,
          beneficiary: contract.contributors[0]?.beneficiary_address,
        })),
      [contracts]
    )
  );
  // Contracts a stake made now could never register: in the new token before the network takes it
  // (the network ignores such a stake, for good), or in SESH once the node's window has ended.
  const cannotRegister = useCallback(
    (contract: { address: string; service_node_pubkey: string }) => {
      const takes = contractTokens.get(contract.address.toLowerCase())?.toLowerCase();
      if (!takes) return false;
      if (takes === stakingTokens.newToken?.address.toLowerCase())
        return networkTakesNewToken === false;
      return (
        takes === stakingTokens.sesh?.address.toLowerCase() &&
        pastSeshWindow.has(contract.service_node_pubkey)
      );
    },
    [contractTokens, stakingTokens, networkTakesNewToken, pastSeshWindow]
  );

  // After the upgrade, SESH contracts are listed only to a wallet or vesting contract holding enough
  // SESH to stake in one; a stake or a slot it already has in a contract still lists that contract.
  const { balance: seshBalance, status: seshBalanceStatus } = useTokenBalance(
    stakingTokens.newToken ? stakingTokens.sesh?.address : undefined,
    activeAddress
  );
  // A balance that can't be read lists them: hiding them would look like nothing to stake in.
  const holdsEnoughSesh = useMemo(() => {
    const { sesh } = stakingTokens;
    if (activeAddress && seshBalanceStatus === 'error') return true;
    if (!sesh || seshBalance === undefined) return false;
    return seshBalance >= parseUnits(String(SESH_CONTRACTS_MIN_BALANCE), sesh.decimals);
  }, [stakingTokens, seshBalance, seshBalanceStatus, activeAddress]);
  const hiddenForSeshBalance = useCallback(
    (contract: { address: string }) => {
      if (!stakingTokens.newToken || holdsEnoughSesh) return false;
      const takes = contractTokens.get(contract.address.toLowerCase())?.toLowerCase();
      return !!takes && takes === stakingTokens.sesh?.address.toLowerCase();
    },
    [stakingTokens, holdsEnoughSesh, contractTokens]
  );

  // A full contract is listed only for a wallet with a stake or a slot in it. Whether it is full
  // depends on its token's requirement, so a contract stays listed until its token is known.
  const contractsToShow = useMemo(
    () =>
      contracts.filter((contract) => {
        if (!isOpen(contract)) return false;
        if (cannotRegister(contract)) return false;
        if (
          getContributedContributor(contract, activeAddress) ||
          getReservedContributorNonContributed(contract, activeAddress)
        )
          return true;
        if (hiddenForSeshBalance(contract)) return false;
        const tokenAddress = contractTokens.get(contract.address.toLowerCase());
        const token = tokenAddress ? stakingTokenFor(stakingTokens, tokenAddress) : undefined;
        if (!token) return true;
        const { minStake, maxStake } = getContributionRangeFromContributors(
          contract.contributors,
          token.requirement
        );
        return minStake > 0n || maxStake > 0n;
      }),
    [
      contracts,
      isOpen,
      cannotRegister,
      activeAddress,
      hiddenForSeshBalance,
      contractTokens,
      stakingTokens,
    ]
  );

  return isStakingDisabled ? (
    <StakingDisabled />
  ) : isError ? (
    <ErrorMessage
      refetch={refetch}
      message={dictionary.rich('error')}
      buttonText={dictionary('errorButton')}
      buttonDataTestId={ButtonDataTestId.Open_Nodes_Error_Retry}
    />
  ) : isLoading ? (
    <NodesListSkeleton />
  ) : hiddenContractsToShow.length ||
    contractsToShow.length ||
    (showAwaitingOperator && awaitingOperatorContracts.length) ? (
    <>
      {showAwaitingOperator
        ? awaitingOperatorContracts
            .filter(isOpen)
            .map((contract) => <OpenNodeCard key={contract.address} contract={contract} />)
        : null}
      {hiddenContractsToShow.filter(isOpen).map((contract) => (
        <OpenNodeCard key={contract.address} contract={contract} showAlreadyRunningWarning />
      ))}
      {contractsToShow.map((contract) => (
        <OpenNodeCard key={contract.address} contract={contract} />
      ))}
    </>
  ) : (
    <NoNodes />
  );
}

function NoNodes() {
  const dictionary = useTranslations('modules.openNodes');
  return (
    <ModuleGridInfoContent>
      <p>{dictionary('noNodesP1')}</p>
      <p>{dictionary.rich('noNodesP2', { link: externalLink(URL.SESSION_NODE_DOCS) })}</p>
    </ModuleGridInfoContent>
  );
}

function StakingDisabled() {
  const dictionary = useTranslations('modules.openNodes');
  return (
    <ModuleGridInfoContent>
      <p>
        {dictionary.rich('stakingDisabled', {
          link: (children: ReactNode) => (
            <Link
              className="font-medium underline"
              href={SOCIALS[Social.Discord].link}
              referrerPolicy="no-referrer"
              target="_blank"
            >
              {children}
            </Link>
          ),
        })}
      </p>
    </ModuleGridInfoContent>
  );
}
