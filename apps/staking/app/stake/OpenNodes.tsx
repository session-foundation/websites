'use client';
import {
  getContributedContributor,
  getReservedContributorNonContributed,
} from '@/app/stake/[address]/StakeInfo';
import { ErrorMessage } from '@/components/ErrorMessage';
import { NodesListSkeleton } from '@/components/NodesListModule';
import { OpenNodeCard } from '@/components/OpenNodeCard';
import { useDisplayStatusBar } from '@/components/StatusBar';
import { useOpenContributorContracts } from '@/hooks/useOpenContributorContracts';
import { PREFERENCE, SOCIALS, URL } from '@/lib/constants';
import { REMOTE_FEATURE_FLAG } from '@/lib/feature-flags';
import { useRemoteFeatureFlagQuery } from '@/lib/feature-flags-client';
import { externalLink } from '@/lib/locale-defaults';
import { getContributionRangeFromContributors } from '@/lib/maths';
import { useAllowTestingErrorToThrow } from '@/lib/testing';
import { useUser } from '@/providers/user-provider';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import { useContractStakingToken } from '@session/contracts/hooks/StakingTokens';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { ModuleGridInfoContent } from '@session/ui/components/ModuleGrid';
import { Social } from '@session/ui/components/SocialLinkList';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { type ReactNode, useMemo } from 'react';
import { usePreferences } from 'usepref';

export default function OpenNodes() {
  useAllowTestingErrorToThrow();
  const dictionary = useTranslations('modules.openNodes');
  const { contracts, network, isFetching, refetch, isError, isLoading } =
    useOpenContributorContracts();
  useDisplayStatusBar({ network, isFetching, refetch });
  const {
    stakes: { hiddenContractsWithStakes, awaitingOperatorContracts },
  } = useUser();

  const { enabled: isStakingDisabled } = useRemoteFeatureFlagQuery(
    REMOTE_FEATURE_FLAG.DISABLE_NODE_STAKING_MULTI
  );

  const { getItem } = usePreferences();
  const showAwaitingOperator = getItem<boolean>(PREFERENCE.OPEN_NODES_SHOW_AWAITING_OPERATOR);

  const openContractBlsKeys = useMemo(() => {
    return new Set(contracts.map(({ pubkey_bls }) => pubkey_bls));
  }, [contracts]);

  const hiddenContractsToShow = useMemo(
    () =>
      hiddenContractsWithStakes.filter(({ pubkey_bls }) => !openContractBlsKeys.has(pubkey_bls)),
    [hiddenContractsWithStakes, openContractBlsKeys]
  );

  // Whether a contract is full depends on its token: OpenNodeCardWithRoom checks each one.
  const contractsToShow = contracts;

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
        ? awaitingOperatorContracts.map((contract) => (
            <OpenNodeCard key={contract.address} contract={contract} />
          ))
        : null}
      {hiddenContractsToShow.map((contract) => (
        <OpenNodeCard key={contract.address} contract={contract} showAlreadyRunningWarning />
      ))}
      {contractsToShow.map((contract) => (
        <OpenNodeCardWithRoom key={contract.address} contract={contract} />
      ))}
    </>
  ) : (
    <NoNodes />
  );
}

/** The contract's card, unless it has no room left and the wallet has no stake or slot in it. */
function OpenNodeCardWithRoom({ contract }: { contract: ContributionContract }) {
  const { activeAddress } = useUser();
  const { token } = useContractStakingToken(contract.address);
  if (
    token &&
    !getContributedContributor(contract, activeAddress) &&
    !getReservedContributorNonContributed(contract, activeAddress)
  ) {
    const { minStake, maxStake } = getContributionRangeFromContributors(
      contract.contributors,
      token.requirement
    );
    if (minStake === 0n && maxStake === 0n) return null;
  }
  return <OpenNodeCard contract={contract} />;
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
