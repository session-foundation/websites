import { NodeContributorList, ToggleCardExpansionButton } from '@/components/NodeCard';
import {
  ClosedByUpgradeAction,
  useIsClosedByUpgrade,
} from '@/components/StakedNode/ClosedByUpgrade';
import { ContractSummary } from '@/components/StakedNode/ContractSummary';
import { StakeCardSnKey } from '@/components/StakedNode/Info/StakeCardSnKey';
import { StakeCardText } from '@/components/StakedNode/Info/StakeCardText';
import { StakeCardWalletAddress } from '@/components/StakedNode/Info/StakeCardWalletAddress';
import { NodeCardActionButton } from '@/components/StakedNode/NodeCardActionButton';
import {
  type ComponentData,
  StakeCard,
  renderOrderedComponents,
} from '@/components/StakedNode/StakeCard';
import { STAKE_CONTRACT_STATE, parseStakeContractState } from '@/components/StakedNode/state';
import { getTotalStakedAmountForAddressFormatted } from '@/components/getTotalStakedAmountForAddressFormatted';
import { useIsPastSeshWindow } from '@/hooks/useIsPastSeshWindow';
import { formatPercentage } from '@/lib/locale-client';
import type { VolatileStorageNodeConfirming } from '@/lib/volatile-storage';
import { useUser } from '@/providers/user-provider';
import {
  ButtonDataTestId,
  NodeCardDataTestId,
  StakedNodeDataTestId,
} from '@/testing/data-test-ids';
import { useContractStakingToken, useStakingToken } from '@session/contracts/hooks/StakingTokens';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type {
  ContributionContract,
  ContributionContractNotReady,
} from '@session/staking-api-js/schema';
import type { statusVariants } from '@session/ui/components/StatusIndicator';
import { ETH_ZERO_ADDRESS } from '@session/util-crypto/constants';
import type { EthereumAddress } from '@session/util-crypto/keys';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';
import type { VariantProps } from 'class-variance-authority';
import { useTranslations } from 'next-intl';
import { type HTMLAttributes, forwardRef, useMemo } from 'react';
import type { Address } from 'viem';

function getContractStatusColor(
  state: STAKE_CONTRACT_STATE
): VariantProps<typeof statusVariants>['status'] {
  switch (state) {
    case STAKE_CONTRACT_STATE.AWAITING_OPERATOR_CONTRIBUTION:
    case STAKE_CONTRACT_STATE.AWAITING_OPERATOR_ACTIVATION:
      return 'yellow';
    case STAKE_CONTRACT_STATE.AWAITING_CONTRIBUTORS:
    case STAKE_CONTRACT_STATE.JOINING:
      return 'blue';
    default:
      return 'grey';
  }
}

const StakedContractCard = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & {
    toggleId: string;
    contract: ContributionContract | ContributionContractNotReady;
    targetWalletAddress?: EthereumAddress;
    /** For a contract the backend doesn't have yet (a confirming registration): its saved token */
    tokenAddress?: Address;
    hideButton?: boolean;
    isDetailedView?: boolean;
    showAlreadyRunningWarning?: boolean;
  }
>(
  (
    {
      contract,
      hideButton,
      isDetailedView = false,
      targetWalletAddress,
      tokenAddress,
      showAlreadyRunningWarning,
      ...props
    },
    ref
  ) => {
    const generalDictionary = useTranslations('general');
    const closedDictionary = useTranslations('nodeCard.closedByUpgrade');
    const generalNodeDictionary = useTranslations('sessionNodes.general');
    const stakingNodeDictionary = useTranslations('sessionNodes.staking');
    const notFoundString = generalDictionary('notFound');

    const sharedProps = {
      forceExpanded: isDetailedView,
      width: isDetailedView ? 'w-max' : 'w-full',
    } as const;
    const { connectedAddress } = useUser();

    const address = targetWalletAddress ?? connectedAddress;

    const { fee, operator_address: operatorAddress, contributors } = contract;
    const { token: contractToken } = useContractStakingToken(
      tokenAddress ? null : contract.address
    );
    const { token: savedToken } = useStakingToken(tokenAddress);
    const token = tokenAddress ? savedToken : contractToken;

    const { formattedStakedBalance, beneficiaryAddress, isOperator } = useMemo(() => {
      const contributor = address
        ? contributors.find((contributor) =>
            areEthereumAddressesEqual(contributor.address, address)
          )
        : null;

      const beneficiaryAddress =
        contributor &&
        !areEthereumAddressesEqual(contributor.beneficiary_address, contributor.address)
          ? contributor.beneficiary_address
          : null;

      return {
        formattedStakedBalance: getTotalStakedAmountForAddressFormatted(
          contributors,
          address,
          token
        ),
        beneficiaryAddress,
        isOperator: areEthereumAddressesEqual(operatorAddress, address),
      };
    }, [contributors, operatorAddress, address, token]);

    const state = parseStakeContractState(contract);
    const closedByUpgrade = useIsClosedByUpgrade(contract);
    // Activating such a contract refunds every stake: its action is the closed contract's instead.
    const pastSeshWindow = useIsPastSeshWindow(contract, token) && !closedByUpgrade;

    const notificationComp = pastSeshWindow ? null : (
      <ContractSummary
        key="notification"
        contract={contract}
        state={state}
        isOperator={isOperator}
        showAlreadyRunningWarning={showAlreadyRunningWarning}
      />
    );

    const contributorsComp = (
      <NodeContributorList
        key="contributors"
        contributors={contract.contributors}
        operatorAddress={contract.operator_address}
        userAddress={address}
        data-testid={StakedNodeDataTestId.Contributor_List}
        showEmptySlots
        token={token}
      />
    );

    const snKeyComp = (
      <StakeCardSnKey
        key="snKey"
        {...sharedProps}
        pubkey={contract.service_node_pubkey}
        tooltipSide={isDetailedView ? 'top' : 'bottom'}
        isOperator={isOperator}
      />
    );

    const operatorComp = (
      <StakeCardWalletAddress
        key="operator"
        {...sharedProps}
        addressLabel="operatorAddress"
        size={'large'}
        address={operatorAddress}
        pubkeyOptions={{
          alwaysShowCopyButton: true,
          force: isDetailedView || hideButton ? 'collapse' : undefined,
        }}
      />
    );

    const beneficiaryComp = beneficiaryAddress ? (
      <StakeCardWalletAddress
        key="beneficiary"
        {...sharedProps}
        addressLabel="beneficiaryAddress"
        size={'large'}
        address={beneficiaryAddress}
        pubkeyOptions={{
          alwaysShowCopyButton: true,
          force: isDetailedView || hideButton ? 'collapse' : undefined,
        }}
      />
    ) : null;

    const stakeComp = (
      <StakeCardText
        key="stake"
        {...sharedProps}
        size={'large'}
        label={stakingNodeDictionary('stakedBalance')}
        content={formattedStakedBalance}
      />
    );

    const feeComp = (
      <StakeCardText
        key="fee"
        {...sharedProps}
        size={'large'}
        label={generalNodeDictionary('operatorFee')}
        content={fee !== null ? formatPercentage(fee / 10_000) : notFoundString}
        hideCopyToClipboardButton
      />
    );

    const buttonComp = hideButton ? null : closedByUpgrade || pastSeshWindow ? (
      <ClosedByUpgradeAction key="actionButton" contract={contract} isOperator={isOperator} />
    ) : (
      <StakedContractCardButton
        key="actionButton"
        contract={contract}
        state={state}
        forceExpanded={showAlreadyRunningWarning}
      />
    );

    const expandButtonComp = (
      <ToggleCardExpansionButton key="expansionButton" htmlFor={props.toggleId} />
    );

    const componentData: Array<ComponentData> = [
      { id: 'notification', component: notificationComp },
      { id: 'contributors', component: contributorsComp },
      { id: 'snKey', component: snKeyComp },
      { id: 'operatorAddress', component: operatorComp },
      { id: 'beneficiaryAddress', component: beneficiaryComp },
      { id: 'stake', component: stakeComp },
      { id: 'fee', component: feeComp },
      { id: 'actionButton', component: buttonComp },
      { id: 'expandButton', component: expandButtonComp },
    ];

    const children = renderOrderedComponents(isDetailedView, componentData);
    return (
      <StakeCard
        ref={ref}
        {...props}
        data-testid={NodeCardDataTestId.Staked_Node}
        title={closedByUpgrade ? closedDictionary('title') : parseStakeContractState(contract)}
        statusIndicatorColor={closedByUpgrade ? 'grey' : getContractStatusColor(state)}
        token={token?.address}
        operatorAddress={contract.operator_address}
      >
        {children}
      </StakeCard>
    );
  }
);
StakedContractCard.displayName = 'StakedContractCard';

function StakedContractCardButton({
  contract,
  state,
  forceExpanded,
}: {
  contract: ContributionContract | ContributionContractNotReady;
  state: STAKE_CONTRACT_STATE;
  forceExpanded?: boolean;
}) {
  const dictionaryOpenNode = useTranslations('nodeCard.open');

  if (state === STAKE_CONTRACT_STATE.JOINING) {
    return null;
  }

  return (
    <NodeCardActionButton
      href={`/stake/${contract.address}`}
      aria-label={dictionaryOpenNode('viewButton.ariaLabel')}
      data-testid={ButtonDataTestId.Node_Card_View}
      variant="outline"
      forceExpanded={forceExpanded}
    >
      {dictionaryOpenNode('viewButton.text')}
    </NodeCardActionButton>
  );
}

export const getStakedContractCardContractFromConfirmation = (
  node: VolatileStorageNodeConfirming
): ContributionContract | ContributionContractNotReady => {
  return {
    service_node_pubkey: node.pubkeyEd25519,
    pubkey_bls: node.pubkeyBls,
    operator_address: node.operatorAddress,
    fee: 0,
    manual_finalize: false,
    status: CONTRIBUTION_CONTRACT_STATUS.Finalized,
    address: ETH_ZERO_ADDRESS,
    contributors: [
      {
        address: node.operatorAddress,
        amount: BigInt(node.stakeAmount),
        beneficiary_address: node.rewardsAddress,
        reserved: BigInt(node.stakeAmount),
      },
    ],
    events: [],
  } satisfies ContributionContract;
};

export { StakedContractCard };
