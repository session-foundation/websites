'use client';
import { ErrorBox } from '@/components/Error/ErrorBox';
import { ErrorMessage } from '@/components/ErrorMessage';
import { NodeListModuleContent, NodesListSkeleton } from '@/components/NodesListModule';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { VIEW_MODE } from '@/components/StakedNode/StakeCard';
import {
  StakedContractCard,
  getStakedContractCardContractFromConfirmation,
} from '@/components/StakedNode/StakedContractCard';
import { StakedNodeCard } from '@/components/StakedNodeCard';
import { useDisplayStatusBar } from '@/components/StatusBar';
import WalletButtonWithLocales from '@/components/WalletButtonWithLocales';
import { useAddressStakes } from '@/hooks/useStakes';
import { PREFERENCE } from '@/lib/constants';
import { internalLink } from '@/lib/locale-defaults';
import { useAllowTestingErrorToThrow } from '@/lib/testing';
import { type useStakes, useUser } from '@/providers/user-provider';
import { useActiveVestingContract } from '@/providers/vesting-provider';
import { ButtonDataTestId, SpecialDataTestId } from '@/testing/data-test-ids';
import {
  useContractsFromBeforeUpgrade,
  useContributionContractTokens,
  useStakingToken,
  useStakingTokens,
} from '@session/contracts/hooks/StakingTokens';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type {
  ContributionContract,
  ContributionContractNotReady,
  Stake,
} from '@session/staking-api-js/schema';
import {
  ModuleGridHeader,
  ModuleGridInfoContent,
  ModuleGridTitle,
} from '@session/ui/components/ModuleGrid';
import { CogIcon } from '@session/ui/icons/CogIcon';
import { XIcon } from '@session/ui/icons/XIcon';
import { cn } from '@session/ui/lib/utils';
import { Button } from '@session/ui/ui/button';
import { Switch } from '@session/ui/ui/switch';
import type { EthereumAddress } from '@session/util-crypto/keys';
import { useTranslations } from 'next-intl';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { usePref } from 'usepref';
import type { Address } from 'viem';

type StakesListProps = {
  stakesData: ReturnType<typeof useStakes>;
  address: EthereumAddress;
  scopeId: string;
  hideButtons?: boolean;
  /** Only the nodes and contracts staking this token: all of them when absent */
  tokenFilter?: Address | null;
};

const sameAddress = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

export function StakedNodesForCurrentActorAddress({
  scopeId = 'none',
  hideButtons = false,
  tokenFilter,
}: { scopeId: string; hideButtons: boolean; tokenFilter?: Address | null }) {
  const { stakes, activeAddress } = useUser();
  return activeAddress ? (
    <StakedNodesFromData
      stakesData={stakes}
      address={activeAddress}
      scopeId={scopeId}
      hideButtons={hideButtons}
      tokenFilter={tokenFilter}
    />
  ) : (
    <NoWallet />
  );
}

export function StakedNodesForAddress({
  address,
  scopeId = 'none',
  hideButtons = false,
}: { scopeId?: string; hideButtons?: boolean; address: EthereumAddress }) {
  const user = useUser();
  const stakes = useAddressStakes(user.contractNodes, address);
  return address ? (
    <StakedNodesFromData
      stakesData={stakes}
      address={address}
      scopeId={scopeId}
      hideButtons={hideButtons}
    />
  ) : null;
}

export function StakedNodesFromData({
  stakesData,
  address,
  scopeId,
  hideButtons,
  tokenFilter,
}: StakesListProps) {
  useAllowTestingErrorToThrow();
  const dictionary = useTranslations('modules.stakedNodes');
  const {
    stakes,
    hiddenContractsWithStakes,
    visibleContracts,
    joiningContracts,
    notFoundJoiningNodes,
    network,
    blockHeight,
    networkTime,
    isLoading,
    isFetching,
    refetch,
    isError,
  } = stakesData;
  useDisplayStatusBar({ network, isLoading, isFetching, refetch });

  const { getItem } = usePref();
  const mode = getItem<string>(PREFERENCE.MY_STAKES_SETTINGS_VIEW) || 'simple';

  const viewMode = mode === 'detailed' ? VIEW_MODE.DETAILED : VIEW_MODE.SIMPLE;

  const isDetailedView = viewMode === VIEW_MODE.DETAILED;
  const { token: seshToken } = useStakingToken(null);
  const allContracts = useMemo(
    () => [...hiddenContractsWithStakes, ...joiningContracts, ...visibleContracts],
    [hiddenContractsWithStakes, joiningContracts, visibleContracts]
  );
  const contractAddresses = useMemo(
    () => allContracts.map(({ address }) => address as Address),
    [allContracts]
  );
  const contractTokens = useContributionContractTokens(contractAddresses, {
    enabled: !!tokenFilter,
  });
  const rows = useMemo(() => {
    const contractToken = ({ address }: { address: string }) =>
      contractTokens.get(address.toLowerCase());

    const items: Array<{
      variant: 'contract' | 'stake';
      key: string;
      toggleId: string;
      contract?: ContributionContract | ContributionContractNotReady | null;
      tokenAddress?: Address;
      stake?: Stake | null;
      showAlreadyRunningWarning?: boolean;
      /** The token the row stakes, for the filter; undefined while it isn't known */
      filterToken: string | undefined;
    }> = [];

    for (const node of notFoundJoiningNodes) {
      items.push({
        filterToken: node.stakingToken,
        variant: 'contract',
        key: node.pubkeyEd25519,
        toggleId: `${scopeId}.${node.pubkeyEd25519}`,
        contract: getStakedContractCardContractFromConfirmation(node),
        tokenAddress: node.stakingToken,
      });
    }

    for (const node of hiddenContractsWithStakes) {
      items.push({
        filterToken: contractToken(node),
        variant: 'contract',
        key: node.address,
        toggleId: `${scopeId}.${node.address}`,
        contract: node,
        showAlreadyRunningWarning: true,
      });
    }

    for (const node of joiningContracts) {
      items.push({
        filterToken: contractToken(node),
        variant: 'contract',
        key: node.address,
        toggleId: `${scopeId}.${node.address}`,
        contract: node,
      });
    }

    for (const node of visibleContracts) {
      if (node.status === CONTRIBUTION_CONTRACT_STATUS.WaitForOperatorContrib) {
        continue;
      }
      items.push({
        filterToken: contractToken(node),
        variant: 'contract',
        key: node.address,
        toggleId: `${scopeId}.${node.address}`,
        contract: node,
      });
    }

    for (const node of stakes) {
      items.push({
        filterToken: node.staking_token ?? seshToken?.address,
        variant: 'stake',
        key: node.contract_id.toString(),
        toggleId: `${scopeId}.${node.contract_id.toString()}`,
        stake: node,
      });
    }

    // A row whose token isn't known yet is kept: the filter only drops what it knows to be another token.
    return items
      .filter(
        ({ filterToken }) => !tokenFilter || !filterToken || sameAddress(filterToken, tokenFilter)
      )
      .map(({ filterToken: _filterToken, ...row }) => row);
  }, [
    notFoundJoiningNodes,
    hiddenContractsWithStakes,
    joiningContracts,
    visibleContracts,
    stakes,
    scopeId,
    tokenFilter,
    seshToken,
    contractTokens,
  ]);

  const myContractAddresses = useMemo(
    () =>
      allContracts
        .filter(({ status }) => status !== CONTRIBUTION_CONTRACT_STATUS.Finalized)
        .map(({ address }) => address as Address),
    [allContracts]
  );
  const closedByUpgrade = useContractsFromBeforeUpgrade(myContractAddresses).size;

  return (
    <NodeListModuleContent>
      {closedByUpgrade ? (
        <div
          className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
          data-testid={SpecialDataTestId.Closed_By_Upgrade_Banner}
        >
          {dictionary('closedByUpgrade', { count: closedByUpgrade })}
        </div>
      ) : null}
      {isError ? (
        <ErrorMessage
          refetch={refetch}
          message={dictionary.rich('error')}
          buttonText={dictionary('errorButton')}
          buttonDataTestId={ButtonDataTestId.Staked_Node_Error_Retry}
        />
      ) : isLoading ? (
        <NodesListSkeleton />
      ) : rows.length && blockHeight && networkTime ? (
        rows.map(({ key, variant, contract, stake, ...rest }) => {
          if (variant === 'contract' && contract) {
            return (
              <StakedContractCard
                {...rest}
                key={key}
                contract={contract}
                isDetailedView={isDetailedView}
                hideButton={hideButtons}
                targetWalletAddress={address}
              />
            );
          }

          if (variant === 'stake' && stake) {
            return (
              <StakedNodeCard
                {...rest}
                key={key}
                stake={stake}
                isDetailedView={isDetailedView}
                hideButton={hideButtons}
                targetWalletAddress={address}
              />
            );
          }

          return null;
        })
      ) : tokenFilter && !rows.length ? (
        <NoNodesForToken token={tokenFilter} />
      ) : (
        <NoNodes />
      )}
    </NodeListModuleContent>
  );
}

export default function StakedNodesModule() {
  const [inSettings, setInSettings] = useState(false);
  const { getItem, setItem } = usePref();

  const mode = getItem<string>(PREFERENCE.MY_STAKES_SETTINGS_VIEW) || 'simple';

  const [stateMode, setStateMode] = useState(mode);

  const dictionary = useTranslations('modules.stakedNodes');
  const [tokenFilter, setTokenFilter] = useState<Address | null>(null);

  const handleChange = () => {
    const newMode = stateMode === 'simple' ? 'detailed' : 'simple';
    setStateMode(newMode);
    setItem(PREFERENCE.MY_STAKES_SETTINGS_VIEW, newMode);
  };

  return (
    <>
      <ModuleGridHeader>
        <ModuleGridTitle className="mx-2 sm:mx-4">{dictionary('title')}</ModuleGridTitle>
        <div className="flex flex-row items-center gap-1 align-middle sm:me-4 sm:gap-2">
          {/* A phone's header has no room for both: the settings take the filter's place while open. */}
          <div className={cn('flex', inSettings && 'hidden md:flex')}>
            <StakingTokenFilter value={tokenFilter} onChange={setTokenFilter} />
          </div>
          {inSettings ? (
            <div className="flex flex-row items-center gap-2">
              Simple
              <Switch
                checked={stateMode === 'detailed'}
                onCheckedChange={handleChange}
                aria-label="Detailed view"
              />
              Detailed
            </div>
          ) : null}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setInSettings((prev) => !prev)}
            data-testid={ButtonDataTestId.My_Stakes_Settings}
          >
            {inSettings ? <XIcon /> : <CogIcon />}
          </Button>
        </div>
      </ModuleGridHeader>
      <ErrorBoundary errorComponent={ErrorBox}>
        <StakedNodesForCurrentActorAddress
          scopeId={'main'}
          hideButtons={false}
          tokenFilter={tokenFilter}
        />
      </ErrorBoundary>
    </>
  );
}

function NoWallet() {
  const dictionary = useTranslations('modules.stakedNodes');
  return (
    <ModuleGridInfoContent>
      <p>{dictionary('noWalletP1')}</p>
      <p>{dictionary('noWalletP2')}</p>
      <WalletButtonWithLocales rounded="md" size="lg" />
    </ModuleGridInfoContent>
  );
}

function NoNodes() {
  const dictionary = useTranslations(
    useActiveVestingContract() ? 'vesting.modules.stakes' : 'modules.stakedNodes'
  );
  return (
    <ModuleGridInfoContent>
      <p>{dictionary('noNodesP1')}</p>
      <p>{dictionary.rich('noNodesP2', { link: internalLink('/stake') })}</p>
      <Link href="/stake" prefetch>
        <Button
          aria-label={dictionary('stakeNowButtonAria')}
          data-testid={ButtonDataTestId.My_Stakes_Stake_Now}
          rounded="md"
          size="lg"
        >
          {dictionary('stakeNowButtonText')}
        </Button>
      </Link>
    </ModuleGridInfoContent>
  );
}

/** The wallet has no stake in the token the list is filtered on: it may well have some in the other. */
function NoNodesForToken({ token }: { token: Address }) {
  const dictionary = useTranslations('modules.stakedNodes');
  const { sesh, newToken } = useStakingTokens();
  const symbol = [sesh, newToken].find((t) => sameAddress(t?.address, token))?.symbol;
  return (
    <ModuleGridInfoContent>
      <p data-testid={SpecialDataTestId.My_Stakes_No_Stakes_For_Token}>
        {dictionary('noNodesForToken', { symbol: symbol ?? '' })}
      </p>
    </ModuleGridInfoContent>
  );
}

/** All, SESH or the new token: shown once the rewards contract has a new token. */
function StakingTokenFilter({
  value,
  onChange,
}: { value: Address | null; onChange: (token: Address | null) => void }) {
  const dictionary = useTranslations('modules.stakedNodes');
  const { sesh, newToken } = useStakingTokens();
  if (!sesh || !newToken) return null;
  return (
    <SegmentedToggle
      compact
      label={dictionary('filterLabel')}
      value={value}
      onChange={onChange}
      options={[
        {
          value: null,
          label: dictionary('filterAll'),
          testId: ButtonDataTestId.My_Stakes_Token_Filter_All,
        },
        {
          value: sesh.address,
          label: sesh.symbol,
          testId: ButtonDataTestId.My_Stakes_Token_Filter_Sesh,
        },
        {
          value: newToken.address,
          label: newToken.symbol,
          testId: ButtonDataTestId.My_Stakes_Token_Filter_New,
        },
      ]}
    />
  );
}
