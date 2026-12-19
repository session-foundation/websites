import {
  type SoloRegistrationFormSchema,
  useRegistrationWizard,
} from '@/app/register/[nodeId]/Registration';
import { ErrorTabRegistration } from '@/app/register/[nodeId]/shared/ErrorTab';
import { RegistrationEditButton } from '@/app/register/[nodeId]/shared/RegistrationEditButton';
import { SubmitSoloVesting } from '@/app/register/[nodeId]/solo/SubmitSoloVesting';
import { SubmitSoloWallet } from '@/app/register/[nodeId]/solo/SubmitSoloWallet';
import { REG_TAB } from '@/app/register/[nodeId]/types';
import { useVestingUnstakedBalance } from '@/app/vested-stakes/modules/VestingUnstakedBalanceModule';
import { ActionModuleRow } from '@/components/ActionModule';
import { ActionModuleFeeAccordionRow } from '@/components/ActionModuleFeeAccordionRow';
import ActionModuleFeeRow from '@/components/ActionModuleFeeRow';
import type { ErrorBoxProps } from '@/components/Error/ErrorBox';
import { useGatedToken } from '@/components/StakingTokenGate';
import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import { WizardSectionDescription } from '@/components/Wizard';
import { useNetworkFeeFormula } from '@/hooks/useNetworkFeeFormula';
import type { UseRegisterNodeParams } from '@/hooks/useRegisterNode';
import useRelativeTime from '@/hooks/useRelativeTime';
import { HANDRAIL_THRESHOLDS, SESSION_NODE, SIGNIFICANT_FIGURES, URL } from '@/lib/constants';
import { formatLocalizedRelativeTimeToNowClient, useFormatDate } from '@/lib/locale-client';
import { useActiveVestingContract } from '@/providers/vesting-provider';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import { addresses, isValidChainId } from '@session/contracts';
import { sumKnown } from '@session/contracts/fees';
import {
  type RegisterNodeContributor,
  type UseAddBlsPubKeyParams,
  useAddBlsPubKeyFeeEstimate,
  useBls381Active,
} from '@session/contracts/hooks/ServiceNodeRewards';
import { formatTokenBigInt, useStakingTokenBalance } from '@session/contracts/hooks/StakingTokens';
import { useAllowanceQuery, useProxyApprovalFeeEstimate } from '@session/contracts/hooks/Token';
import {
  type UseVestingAddBlsPubKeyParams,
  useVestingAddBLSPubKeyFeeEstimate,
  useVestingDeploySoloContractFeeEstimate,
} from '@session/contracts/hooks/TokenVestingStaking';
import { PubKey } from '@session/ui/components/PubKey';
import { cn } from '@session/ui/lib/utils';
import { Form, FormErrorMessage } from '@session/ui/ui/form';
import { AlertTooltip, Tooltip } from '@session/ui/ui/tooltip';
import { type EthereumAddress, isEthereumAddress } from '@session/util-crypto/keys';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useTranslations } from 'next-intl';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { useMemo, useState } from 'react';
import type { Address } from 'viem';

export function SubmitSoloTab() {
  const [params, setParams] = useState<UseRegisterNodeParams | null>(null);

  const {
    props,
    setIsSubmitting,
    formSolo,
    address,
    vestingContract,
    isVestingMode,
    grandfatheredBeneficiary,
  } = useRegistrationWizard();
  const stakingToken = useGatedToken();
  const requirement = stakingToken.requirement;
  const { value: tokenBalanceValue, formatted: tokenBalance } =
    useStakingTokenBalance(stakingToken);
  const formatAmount = (value: bigint | null | undefined) =>
    formatTokenBigInt(value, stakingToken, 0);
  const { chainId } = useWallet();
  const { formattedAmount: balanceVesting, amount: balanceVestingValue } =
    useVestingUnstakedBalance();
  const activeVestingContract = useActiveVestingContract();

  const balanceValue = activeVestingContract ? balanceVestingValue : tokenBalanceValue;
  const balance = activeVestingContract ? balanceVesting : tokenBalance;

  const dict = useTranslations('actionModules.registration.shared.submit');
  const dictSubmit = useTranslations('actionModules.registration.submitSolo');
  const dictFee = useTranslations('fee');
  const dictRegistrationShared = useTranslations('actionModules.registration.shared');
  const dictShared = useTranslations('actionModules.shared');
  const dictSessionNode = useTranslations('sessionNodes.general');

  const contractAddress = useMemo(
    () => (isValidChainId(chainId) ? addresses.ServiceNodeRewards[chainId] : null),
    [chainId]
  );

  const { allowance } = useAllowanceQuery({
    contractAddress,
    gcTime: Number.POSITIVE_INFINITY,
    tokenAddress: stakingToken.address,
  });

  const rewardsAddress = formSolo.watch('rewardsAddress');

  const needsApproval = allowance === null || allowance < requirement;

  const {
    fee: feeProxyApproval,
    gasAmount: gasAmountProxyApproval,
    gasPrice: gasPriceProxyApproval,
  } = useProxyApprovalFeeEstimate({
    contractAddress,
    amount: requirement,
    tokenAddress: stakingToken.address,
  });

  const { addBlsFeeParams, addBlsVestingFeeParams } = useMemo(() => {
    const addBlsFeeParams = {
      contributors: [
        {
          // This is fine, its to get the fee estimate
          staker: { addr: address, beneficiary: rewardsAddress as EthereumAddress },
          stakedAmount: requirement,
        },
      ],
      blsPubKey: props.blsKey,
      blsSignature: props.blsSignature,
      nodePubKey: props.ed25519PubKey,
      userSignature: props.ed25519Signature,
      bls381: props.bls381,
      lane: stakingToken.lane,
    } satisfies UseAddBlsPubKeyParams;

    const addBlsVestingFeeParams = {
      blsPubKey: props.blsKey,
      blsSignature: props.blsSignature,
      nodePubKey: props.ed25519PubKey,
      userSignature: props.ed25519Signature,
      fee: 0,
      rewardsAddress: rewardsAddress as Address,
      vestingContractAddress: vestingContract?.address as Address,
    } satisfies UseVestingAddBlsPubKeyParams;

    return {
      addBlsFeeParams,
      addBlsVestingFeeParams,
    };
  }, [props, rewardsAddress, address, vestingContract, requirement, stakingToken]);

  const formattedPreparedAtDate = useFormatDate(props.preparedAt, {
    dateStyle: 'full',
    timeStyle: 'full',
  });

  const {
    fee: feeAddBlsPubKey,
    gasAmount: gasAmountAddBlsPubKey,
    gasPrice: gasPriceAddBlsPubKey,
  } = useAddBlsPubKeyFeeEstimate(addBlsFeeParams);

  const { feeFormatted: feeFormattedProxyApproval, formula: formulaProxyApproval } =
    useNetworkFeeFormula({
      fee: feeProxyApproval,
      gasAmount: gasAmountProxyApproval,
      gasPrice: gasPriceProxyApproval,
      maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_BREAKDOWN,
    });

  const { feeFormatted: feeFormattedAddBlsPubKey, formula: formulaAddBlsPubKey } =
    useNetworkFeeFormula({
      fee: feeAddBlsPubKey,
      gasAmount: gasAmountAddBlsPubKey,
      gasPrice: gasPriceAddBlsPubKey,
      maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_BREAKDOWN,
    });

  const gasPrice = gasPriceAddBlsPubKey ?? gasPriceProxyApproval;

  const { feeFormatted: feeEstimate } = useNetworkFeeFormula({
    fee: sumKnown(feeProxyApproval, feeAddBlsPubKey),
    gasAmount: sumKnown(gasAmountProxyApproval, gasAmountAddBlsPubKey),
    gasPrice,
    maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_TOTAL,
  });

  const { bls381Active } = useBls381Active();
  const vestingLegacyFee = useVestingAddBLSPubKeyFeeEstimate(addBlsVestingFeeParams);
  // The contribution that follows can't be estimated until the contract it fills exists.
  const vestingDeployFee = useVestingDeploySoloContractFeeEstimate({
    bls381: props.bls381,
    nodePubKey: props.ed25519PubKey,
    vestingContractAddress: vestingContract?.address as Address,
  });
  const {
    fee: feeVesting,
    gasPrice: gasPriceVesting,
    gasAmount: gasAmountVesting,
  } = bls381Active ? vestingDeployFee : vestingLegacyFee;

  const gasHighShowTooltip = !!(gasPrice && gasPrice > HANDRAIL_THRESHOLDS.GAS_PRICE);

  const onSubmit = (data: SoloRegistrationFormSchema) => {
    try {
      setIsSubmitting(true);

      const rewardsAddress = isEthereumAddress(data.rewardsAddress)
        ? data.rewardsAddress
        : undefined;

      if (!rewardsAddress) {
        formSolo.setError('root', {
          type: 'manual',
          message: 'Rewards Address is not a valid Ethereum Address',
        });
        return;
      }

      if (!isEthereumAddress(address)) {
        formSolo.setError('root', {
          type: 'manual',
          message: 'Wallet Address is not a valid Ethereum Address',
        });
        return;
      }

      const contributors = [
        {
          staker: {
            addr: address,
            beneficiary: rewardsAddress,
          },
          stakedAmount: requirement,
        },
      ] as const satisfies Array<RegisterNodeContributor>;

      setParams({
        contributors,
        blsPubKey: props.blsKey,
        blsSignature: props.blsSignature,
        nodePubKey: props.ed25519PubKey,
        userSignature: props.ed25519Signature,
        bls381: props.bls381,
        lane: stakingToken.lane,
        tokenAddress: stakingToken.address,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex w-full flex-col gap-3.5">
      <ActionModuleRow
        label={dictSessionNode('publicKeyShort')}
        tooltip={dictSessionNode('publicKeyDescription')}
      >
        <PubKey
          pubKey={props.ed25519PubKey}
          force="collapse"
          alwaysShowCopyButton
          leadingChars={8}
          trailingChars={4}
        />
      </ActionModuleRow>
      {/* TODO(bls381-ui): after the switch the node registers with `props.bls381.pubKey`, not this BN254 key: which to show? */}
      <ActionModuleRow
        label={dictSessionNode('blsKey')}
        tooltip={dictSessionNode('blsKeyDescription')}
      >
        <PubKey
          pubKey={props.blsKey}
          force="collapse"
          alwaysShowCopyButton
          leadingChars={8}
          trailingChars={4}
        />
      </ActionModuleRow>
      <ActionModuleRow label={dict('preparedAt')} tooltip={dict('preparedAtDescription')}>
        <Tooltip tooltipContent={formattedPreparedAtDate}>
          <div className="cursor-pointer">
            {formatLocalizedRelativeTimeToNowClient(props.preparedAt, { addSuffix: true })}
          </div>
        </Tooltip>
      </ActionModuleRow>
      <ActionModuleRow
        label={dictShared('rewardsAddress')}
        tooltip={dictShared('rewardsAddressDescription')}
      >
        <PubKey
          pubKey={rewardsAddress}
          force="collapse"
          alwaysShowCopyButton
          leadingChars={8}
          trailingChars={4}
          className="font-semibold"
        />
        {grandfatheredBeneficiary ? null : (
          <RegistrationEditButton
            aria-label={dictRegistrationShared('buttonEditField.aria')}
            data-testid={ButtonDataTestId.Registration_Submit_Solo_Edit_Rewards_Address}
            tab={REG_TAB.REWARDS_ADDRESS_INPUT_SOLO}
          />
        )}
      </ActionModuleRow>
      <ActionModuleRow
        label={dictShared('stakeAmount')}
        tooltip={dictShared('stakeAmountDescription', { tokenSymbol: stakingToken.symbol })}
      >
        <span className="inline-flex items-center gap-1.5">
          {balanceValue !== undefined && balanceValue < requirement ? (
            <AlertTooltip
              tooltipContent={dictShared('notEnoughTokensAlert', {
                tokenSymbol: stakingToken.symbol,
                walletAmount: balance,
                tokenAmount: formatAmount(requirement),
              })}
            />
          ) : null}
          <span className="font-semibold">{formatAmount(requirement)}</span>
        </span>
      </ActionModuleRow>
      {isVestingMode ? (
        <ActionModuleFeeRow
          fee={feeVesting}
          gasAmount={gasAmountVesting}
          gasPrice={gasPriceVesting}
          last
        />
      ) : (
        <ActionModuleFeeAccordionRow
          label={dictFee('networkFee')}
          tooltip={
            <WizardSectionDescription
              className="text-base md:text-base"
              description={dictFee.rich('networkFeeTooltip', {
                linkOut: '',
              })}
              href={URL.GAS_INFO}
            />
          }
          fees={[
            {
              label: dictShared('proxyApprovalCost'),
              fee: feeFormattedProxyApproval,
              tooltip: formulaProxyApproval,
              hasExemption: !needsApproval,
              exemptionReason: dictShared('proxyApprovalNotNeededTooltip', {
                amount: formatAmount(allowance),
              }),
            },
            {
              label: dictSubmit('addBlsPubKeyCost'),
              fee: feeFormattedAddBlsPubKey,
              // Its estimate runs the call, which takes the stake: it fails until the approval is mined.
              missingEstimateText: needsApproval ? dictFee('estimatedAfterApproval') : undefined,
              tooltip: formulaAddBlsPubKey,
            },
          ]}
          totalFee={needsApproval ? feeEstimate : feeFormattedAddBlsPubKey}
          hasMissingEstimatesTooltipContent={dictFee('missingFees')}
          gasHighShowTooltip={gasHighShowTooltip}
          gasHighTooltip={
            <WizardSectionDescription
              className="text-base md:text-base"
              description={dictFee.rich('gasHigh', {
                linkOut: '',
              })}
              href={URL.GAS_INFO}
            />
          }
        />
      )}
      <Form {...formSolo}>
        <form onSubmit={formSolo.handleSubmit(onSubmit)} className={cn(params ? 'hidden' : '')}>
          <WalletInteractionButtonWithLocales
            type="submit"
            className="w-full"
            data-testid={ButtonDataTestId.Registration_Submit_Solo_Confirm}
            aria-label={dictRegistrationShared('buttonConfirmAndStake.aria')}
          >
            {dictRegistrationShared('buttonConfirmAndStake.text')}
          </WalletInteractionButtonWithLocales>
          <FormErrorMessage />
        </form>
      </Form>
      <ErrorBoundary errorComponent={ErrorSolo}>
        {params ? (
          isVestingMode ? (
            <SubmitSoloVesting params={params} />
          ) : (
            <SubmitSoloWallet params={params} />
          )
        ) : null}
      </ErrorBoundary>
    </div>
  );
}

export function useConfirmationProgress(endTimestampMs?: number | null, addSuffix?: boolean) {
  const enabled = !!endTimestampMs;

  const endDateEstimate = useMemo(
    () => (endTimestampMs ? new Date(endTimestampMs) : null),
    [endTimestampMs]
  );

  const remainingTimeEst = useRelativeTime(endDateEstimate, { addSuffix });

  const confirmations = endDateEstimate
    ? Math.min(
        Math.floor(
          SESSION_NODE.NETWORK_REQUIRED_CONFIRMATIONS -
            (SESSION_NODE.NETWORK_REQUIRED_CONFIRMATIONS *
              (endDateEstimate.getTime() - Date.now())) /
              SESSION_NODE.NETWORK_CONFIRMATION_TIME_AVG_MS
        ),
        SESSION_NODE.NETWORK_REQUIRED_CONFIRMATIONS
      )
    : 0;

  return {
    remainingTimeEst,
    enabled,
    confirmations,
  };
}

export type UseConfirmationProgressReturn = ReturnType<typeof useConfirmationProgress>;

function ErrorSolo({ error }: ErrorBoxProps) {
  const dict = useTranslations('actionModules.registration.errorSolo');
  return <ErrorTabRegistration error={error} dict={dict} />;
}
