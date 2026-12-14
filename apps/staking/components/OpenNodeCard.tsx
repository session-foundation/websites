'use client';

import {
  getContributedContributor,
  getContributionRangeForWallet,
  getReservedContributorNonContributed,
} from '@/app/stake/[address]/StakeInfo';
import {
  InfoNodeCard,
  NodeItem,
  NodeItemLabel,
  NodeItemSeparator,
  NodeItemValue,
} from '@/components/InfoNodeCard';
import { STAKE_CONTRACT_STATE, parseStakeContractState } from '@/components/StakedNode/state';
import { NodeOperatorIndicator } from '@/components/StakedNodeCard';
import { useSeshContractDeadline } from '@/hooks/useSeshContractDeadline';
import { formatDate, formatPercentage } from '@/lib/locale-client';
import { getTotalStaked } from '@/lib/maths';
import { useUser } from '@/providers/user-provider';
import { ButtonDataTestId, NodeCardDataTestId, SpecialDataTestId } from '@/testing/data-test-ids';
import {
  type StakingToken,
  formatTokenBigInt,
  useContractStakingToken,
} from '@session/contracts/hooks/StakingTokens';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { ContactIcon } from '@session/ui/icons/ContactIcon';
import { SessionTokenIcon } from '@session/ui/icons/SessionTokenIcon';
import { cn } from '@session/ui/lib/utils';
import { AlertTooltip, Tooltip } from '@session/ui/ui/tooltip';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';
import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { type HTMLAttributes, forwardRef, useMemo } from 'react';

export const StakedToIndicator = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    tokenAmount: bigint;
    token: StakingToken;
    hideTextOnMobile?: boolean;
  }
>(({ className, hideTextOnMobile, tokenAmount, token, ...props }, ref) => {
  const dictionary = useTranslations('nodeCard.open');

  return (
    <>
      <Tooltip
        tooltipContent={dictionary('stakedToTooltip', {
          tokenAmount: formatTokenBigInt(tokenAmount, token),
        })}
      >
        <div
          ref={ref}
          className={cn(
            'flex flex-row items-center gap-1 align-middle font-normal text-session-green text-sm md:text-base',
            className
          )}
          {...props}
        >
          <SessionTokenIcon className="h-3.5 w-3.5 fill-session-green" />
          {hideTextOnMobile ? (
            <span className="hidden md:block">{dictionary('stakedTo')}</span>
          ) : (
            dictionary('stakedTo')
          )}
        </div>
      </Tooltip>
    </>
  );
});

const OpenNodeCard = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    contract: ContributionContract;
    forceSmall?: boolean;
    showAlreadyRunningWarning?: boolean;
  }
>(({ className, forceSmall, showAlreadyRunningWarning, contract, ...props }, ref) => {
  const dictionary = useTranslations('nodeCard.open');
  const generalNodeDictionary = useTranslations('sessionNodes.general');
  const dictGeneral = useTranslations('general');
  const titleFormat = useTranslations('modules.title');
  const pathname = usePathname();
  const { activeAddress } = useUser();

  const { isOperator, contributor, reservedContributor } = useMemo(() => {
    return {
      isOperator: areEthereumAddressesEqual(contract.operator_address, activeAddress),
      contributor: getContributedContributor(contract, activeAddress),
      reservedContributor: getReservedContributorNonContributed(contract, activeAddress),
    };
  }, [contract, activeAddress]);

  const { token } = useContractStakingToken(contract.address);
  const totalStaked = getTotalStaked(contract.contributors);
  const known = token
    ? { token, ...getContributionRangeForWallet(contract, activeAddress, token.requirement) }
    : undefined;
  // Until the contract's token is known its amounts can't be scaled, so they show as loading.
  const amount = (value: (k: NonNullable<typeof known>) => bigint, decimals?: number) =>
    known ? formatTokenBigInt(value(known), known.token, decimals) : <AmountSkeleton />;

  const connectedWalletNonContributedReservedStakeAmount =
    (!contributor && reservedContributor?.reserved) || 0;

  const state = parseStakeContractState(contract);

  const isActive = pathname === `/stake/${contract.address}`;

  return (
    <InfoNodeCard
      ref={ref}
      className={className}
      data-testid={NodeCardDataTestId.Open_Node_Card}
      pubKey={contract.service_node_pubkey}
      statusIndicatorColour={
        state === STAKE_CONTRACT_STATE.AWAITING_OPERATOR_CONTRIBUTION || showAlreadyRunningWarning
          ? 'yellow'
          : connectedWalletNonContributedReservedStakeAmount
            ? 'green'
            : 'blue'
      }
      isActive={pathname === `/stake/${contract.address}`}
      forceSmall={forceSmall}
      button={
        !isActive
          ? {
              ariaLabel: dictionary('viewButton.ariaLabel'),
              text: dictionary('viewButton.text'),
              dataTestId: ButtonDataTestId.Node_Card_View,
              link: `/stake/${contract.address}`,
            }
          : undefined
      }
      warnings={
        <>
          {showAlreadyRunningWarning ? (
            <AlertTooltip
              iconClassName="h-4 w-4 md:h-10 md:w-10"
              tooltipContent={dictionary('errorStakedButAlreadyRunning')}
            />
          ) : null}
          {state === STAKE_CONTRACT_STATE.AWAITING_OPERATOR_CONTRIBUTION ? (
            <AlertTooltip
              iconClassName="h-10 w-10"
              tooltipContent={dictionary('youOperatorNotStaked')}
            />
          ) : connectedWalletNonContributedReservedStakeAmount && token ? (
            <Tooltip
              tooltipContent={dictionary('youReservedNotContributed', {
                tokenAmount: formatTokenBigInt(
                  connectedWalletNonContributedReservedStakeAmount,
                  token
                ),
              })}
            >
              <ContactIcon className="h-10 w-10 stroke-session-green" />
            </Tooltip>
          ) : null}
        </>
      }
      {...props}
    >
      {isOperator ? (
        <NodeItem className="-ms-0.5 mb-0.5 flex flex-row items-center gap-1.5 align-middle">
          <NodeOperatorIndicator isConnectedWallet />
        </NodeItem>
      ) : null}
      {contributor ? (
        <NodeItem className="-ms-0.5 mb-0.5 flex flex-row items-center align-middle">
          {token ? (
            <StakedToIndicator
              className="me-1.5"
              hideTextOnMobile
              tokenAmount={contributor.amount}
              token={token}
            />
          ) : null}
          <NodeItemValue>{amount(() => contributor.amount, 1)}</NodeItemValue>
        </NodeItem>
      ) : null}
      {!contributor ? (
        <NodeItem className="sm:flex-nowrap sm:text-nowrap">
          <NodeItemLabel className="inline-flex sm:flex-nowrap sm:text-nowrap lg:hidden">
            {titleFormat('format', { title: dictionary('min') })}
          </NodeItemLabel>
          <NodeItemLabel className="hidden sm:flex-nowrap sm:text-nowrap lg:inline-flex">
            {titleFormat('format', { title: dictionary('minContribution') })}
          </NodeItemLabel>
          <NodeItemValue>
            {amount((k) => reservedContributor?.reserved || k.minStake, 2)}
          </NodeItemValue>
        </NodeItem>
      ) : null}
      <NodeItemSeparator className="hidden md:block" />
      {contributor ? (
        <NodeItem className="hidden md:block">
          <NodeItemLabel>
            {titleFormat('format', { title: dictionary('remainingStake') })}
          </NodeItemLabel>
          <NodeItemValue>{amount((k) => k.token.requirement - totalStaked, 2)}</NodeItemValue>
        </NodeItem>
      ) : (
        <NodeItem className="hidden md:block">
          <NodeItemLabel>{titleFormat('format', { title: dictionary('max') })}</NodeItemLabel>
          <NodeItemValue>{amount((k) => k.maxStake, 2)}</NodeItemValue>
        </NodeItem>
      )}
      <NodeItemSeparator />
      <NodeItem>
        <NodeItemLabel>
          {titleFormat('format', { title: generalNodeDictionary('operatorFeeShort') })}
        </NodeItemLabel>
        <NodeItemValue>
          {contract.fee !== null ? formatPercentage(contract.fee / 10000) : dictGeneral('notFound')}
        </NodeItemValue>
      </NodeItem>
      <SeshDeadlineItem contract={contract} token={token} />
    </InfoNodeCard>
  );
});
OpenNodeCard.displayName = 'OpenNodeCard';

/** For a SESH contract, the date it has to register its node by: the end of the node's window. */
function SeshDeadlineItem({
  contract,
  token,
}: { contract: ContributionContract; token?: StakingToken }) {
  const dictionary = useTranslations('nodeCard.open');
  const titleFormat = useTranslations('modules.title');
  const seshDeadline = useSeshContractDeadline(contract, token);
  if (!seshDeadline) return null;
  return (
    <>
      <NodeItemSeparator />
      <NodeItem>
        <NodeItemLabel>{titleFormat('format', { title: dictionary('registerBy') })}</NodeItemLabel>
        <NodeItemValue>
          <span data-testid={SpecialDataTestId.Open_Node_Card_Sesh_Deadline}>
            {formatDate(seshDeadline, { dateStyle: 'medium', timeStyle: 'short' })}
          </span>
        </NodeItemValue>
      </NodeItem>
    </>
  );
}

export { OpenNodeCard };

/** Holds an amount's place on its line, about as wide as "1,333.33 SESH", so nothing moves when it loads. */
function AmountSkeleton() {
  return (
    <span className="inline-block h-[0.9em] w-[10ch] animate-pulse rounded-md bg-muted align-[-0.1em]" />
  );
}
