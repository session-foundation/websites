import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import {
  ClaimTokenBalances,
  ClaimTokenNotes,
} from '@/app/mystakes/modules/claim/ClaimTokenBalances';
import { ActionModuleRow } from '@/components/ActionModule';
import { ActionModuleFeeAccordionRow } from '@/components/ActionModuleFeeAccordionRow';
import { useFormattedTokenAmounts } from '@/components/TokenAmounts';
import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import { WizardSectionDescription } from '@/components/Wizard';
import useClaimRewards, { claimRewardsArgsFromSignature } from '@/hooks/useClaimRewards';
import { useNetworkBalances } from '@/hooks/useNetworkBalances';
import { useNetworkFeeFormula } from '@/hooks/useNetworkFeeFormula';
import { DYNAMIC_MODULE, HANDRAIL_THRESHOLDS, SIGNIFICANT_FIGURES, URL } from '@/lib/constants';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import { useStakingTokens } from '@session/contracts/hooks/StakingTokens';
import { formatSENTBigInt } from '@session/contracts/hooks/Token';
import type { BlsRewardsSignatureResponse } from '@session/staking-api-js/schema';
import { toast } from '@session/ui/lib/toast';
import { PROGRESS_STATUS, Progress } from '@session/ui/motion/progress';
import { AlertDialogFooter } from '@session/ui/ui/alert-dialog';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

/** The claim button's label for screen readers: what it claims, in every token from the hard fork. */
const claimButtonAria = (
  dictionary: ClaimDict,
  multiToken: boolean,
  tokenAmount: string,
  fee: string | null | undefined
) =>
  multiToken
    ? dictionary('dialog.buttons.submitAllAria', { tokenAmount, gasAmount: fee ?? 0 })
    : dictionary('dialog.buttons.submitAria', { tokenAmount, gasAmount: fee ?? 0 });

const isInProgressOrDone = (status: PROGRESS_STATUS) =>
  status === PROGRESS_STATUS.SUCCESS || status === PROGRESS_STATUS.PENDING;

/**
 * What a network signature lets `address` claim: the signed balances of every token (from the hard
 * fork) or one SESH amount, the claim's arguments, and what is unclaimed, formatted. No arguments
 * while the contract cannot take the signature yet (`awaitingUpgrade`) or it signs no amount.
 */
function useClaimFromSignature(address: Address, claimData: BlsRewardsSignatureResponse) {
  const { refetch, unclaimed, byToken } = useNetworkBalances({ addressOverride: address });

  const signedBalances = useMemo(
    () =>
      claimData.rewards.balances?.map(({ token, amount }) => ({ token: token as Address, amount })),
    [claimData]
  );
  const { newToken, isLoading: isLoadingTokens } = useStakingTokens();
  // From the hard fork the network signs every token's balance, which only the upgraded contract takes.
  const awaitingUpgrade = !!signedBalances && !isLoadingTokens && !newToken;

  const formattedTokensUnclaimed = useFormattedTokenAmounts(
    byToken.map(({ token, unclaimed }) => ({ token, amount: unclaimed })),
    DYNAMIC_MODULE.ROUNDED_DECIMALS
  );
  const formattedUnclaimed = signedBalances
    ? formattedTokensUnclaimed
    : formatSENTBigInt(unclaimed, DYNAMIC_MODULE.ROUNDED_DECIMALS);

  const claimRewardsArgs = useMemo(
    () => (awaitingUpgrade ? null : claimRewardsArgsFromSignature(address, claimData.rewards)),
    [address, claimData, awaitingUpgrade]
  );

  return { refetch, signedBalances, awaitingUpgrade, formattedUnclaimed, claimRewardsArgs };
}

export function ClaimTokens({
  address,
  claimData,
  dictionary,
  refetchBalance,
}: {
  address: Address;
  claimData: BlsRewardsSignatureResponse;
  dictionary: ClaimDict;
  refetchBalance?: () => void;
}) {
  const dictionaryFee = useTranslations('fee');
  const [overrideFormattedUnclaimed, setOverrideFormattedUnclaimed] = useState<string | null>(null);
  const { refetch, signedBalances, awaitingUpgrade, formattedUnclaimed, claimRewardsArgs } =
    useClaimFromSignature(address, claimData);
  const unclaimedRewardsAmount = overrideFormattedUnclaimed ?? formattedUnclaimed;

  const {
    updateBalanceAndClaimRewards,
    claimFee,
    claimGasPrice,
    claimGasAmountEstimate,
    updateBalanceFee,
    updateBalanceGasPrice,
    updateBalanceGasAmountEstimate,
    updateRewardsBalanceStatus,
    claimRewardsStatus,
    enabled,
    skipUpdateBalance,
    updateRewardsBalanceErrorMessage,
    claimRewardsErrorMessage,
  } = useClaimRewards(claimRewardsArgs ?? undefined);

  const { feeFormatted: feeEstimateClaim, formula: feeFormulaClaim } = useNetworkFeeFormula({
    fee: claimFee,
    gasAmount: claimGasAmountEstimate,
    gasPrice: claimGasPrice,
    maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_BREAKDOWN,
  });

  const { feeFormatted: feeEstimateUpdate, formula: feeFormulaUpdate } = useNetworkFeeFormula({
    fee: updateBalanceFee,
    gasAmount: updateBalanceGasAmountEstimate,
    gasPrice: updateBalanceGasPrice,
    maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_BREAKDOWN,
  });

  const { feeFormatted: feeEstimate } = useNetworkFeeFormula({
    fee: updateBalanceFee || claimFee ? (updateBalanceFee ?? 0n) + (claimFee ?? 0n) : null,
    gasAmount:
      updateBalanceGasAmountEstimate || claimGasAmountEstimate
        ? (updateBalanceGasAmountEstimate ?? 0n) + (claimGasAmountEstimate ?? 0n)
        : null,
    gasPrice: updateBalanceGasPrice ?? claimGasPrice ?? null,
    maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_TOTAL,
  });

  const gasPrice = updateBalanceGasPrice ?? claimGasPrice;

  const gasHighShowTooltip = !!(gasPrice && gasPrice > HANDRAIL_THRESHOLDS.GAS_PRICE);

  const handleClick = () => {
    if (claimRewardsArgs) {
      setOverrideFormattedUnclaimed(formattedUnclaimed);
      updateBalanceAndClaimRewards(claimRewardsArgs);
    }
  };

  const isButtonDisabled =
    !claimRewardsArgs ||
    isInProgressOrDone(skipUpdateBalance ? claimRewardsStatus : updateRewardsBalanceStatus);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Only trigger on status changes
  useEffect(() => {
    if (claimRewardsStatus === PROGRESS_STATUS.SUCCESS) {
      toast.success(dictionary('dialog.successToast', { tokenAmount: unclaimedRewardsAmount }));
      void refetch();
      void refetchBalance?.();
    } else if (claimRewardsStatus === PROGRESS_STATUS.ERROR) {
      toast.error(claimRewardsErrorMessage);
      setOverrideFormattedUnclaimed(null);
    }
  }, [claimRewardsStatus]);

  return (
    <>
      <div className="flex flex-col gap-4">
        <ActionModuleRow
          label={dictionary('dialog.amountClaimable')}
          tooltip={dictionary('dialog.amountClaimableTooltip')}
        >
          <ClaimAmount
            address={address}
            signedBalances={signedBalances}
            formattedAmount={unclaimedRewardsAmount}
            claimed={claimRewardsStatus === PROGRESS_STATUS.SUCCESS}
            dictionary={dictionary}
          />
        </ActionModuleRow>
        <ClaimTokenNotes
          address={address}
          balances={signedBalances}
          claimed={claimRewardsStatus === PROGRESS_STATUS.SUCCESS}
          dictionary={dictionary}
        />
        <ActionModuleFeeAccordionRow
          label={dictionaryFee('networkFee')}
          tooltip={
            <WizardSectionDescription
              className="text-base md:text-base"
              description={dictionaryFee.rich('networkFeeTooltip', {
                linkOut: '',
              })}
              href={URL.GAS_INFO}
            />
          }
          fees={[
            {
              label: dictionary('dialog.updateBalanceCost'),
              fee: feeEstimateUpdate,
              tooltip: feeFormulaUpdate,
              hasExemption: skipUpdateBalance,
              exemptionReason: dictionary('dialog.updateBalanceCostExemptionReason'),
            },
            {
              label: dictionary('dialog.claimRewardsCost'),
              fee: feeEstimateClaim,
              tooltip: feeFormulaClaim,
            },
          ]}
          hasMissingEstimatesTooltipContent={dictionaryFee('missingFees')}
          gasHighTooltip={
            <WizardSectionDescription
              className="text-base md:text-base"
              description={dictionaryFee.rich('gasHigh', {
                linkOut: '',
              })}
              href={URL.GAS_INFO}
            />
          }
          gasHighShowTooltip={gasHighShowTooltip}
          totalFee={feeEstimate}
        />
      </div>
      <AlertDialogFooter className="mt-4 flex flex-col gap-6 sm:flex-col">
        {!claimRewardsArgs ? (
          <ClaimUnavailable awaitingUpgrade={awaitingUpgrade} dictionary={dictionary} />
        ) : null}
        <WalletInteractionButtonWithLocales
          variant="outline"
          rounded="md"
          size="lg"
          aria-label={claimButtonAria(
            dictionary,
            !!signedBalances,
            unclaimedRewardsAmount,
            feeEstimate
          )}
          className="w-full"
          data-testid={ButtonDataTestId.Claim_Tokens_Submit}
          disabled={isButtonDisabled}
          onClick={handleClick}
        >
          {dictionary(signedBalances ? 'dialog.buttons.submitAll' : 'dialog.buttons.submit')}
        </WalletInteractionButtonWithLocales>
        {enabled ? (
          <Progress
            steps={[
              {
                text: {
                  [PROGRESS_STATUS.IDLE]: dictionary('stage.balance.idle'),
                  [PROGRESS_STATUS.PENDING]: dictionary('stage.balance.pending'),
                  [PROGRESS_STATUS.SUCCESS]: dictionary('stage.balance.success'),
                  [PROGRESS_STATUS.ERROR]: updateRewardsBalanceErrorMessage,
                },
                status: skipUpdateBalance ? PROGRESS_STATUS.SUCCESS : updateRewardsBalanceStatus,
              },
              {
                text: {
                  [PROGRESS_STATUS.IDLE]: dictionary('stage.claim.idle', {
                    tokenAmount: unclaimedRewardsAmount,
                  }),
                  [PROGRESS_STATUS.PENDING]: dictionary('stage.claim.pending', {
                    tokenAmount: unclaimedRewardsAmount,
                  }),
                  [PROGRESS_STATUS.SUCCESS]: dictionary('stage.claim.success', {
                    tokenAmount: unclaimedRewardsAmount,
                  }),
                  [PROGRESS_STATUS.ERROR]: claimRewardsErrorMessage,
                },
                status: claimRewardsStatus,
              },
            ]}
          />
        ) : null}
      </AlertDialogFooter>
    </>
  );
}

/** Each signed token's amount (from the hard fork), or the one SESH amount before it. */
function ClaimAmount({
  address,
  signedBalances,
  formattedAmount,
  claimed,
  dictionary,
}: {
  address: Address;
  signedBalances?: Array<{ token: Address; amount: bigint }>;
  formattedAmount: string;
  claimed: boolean;
  dictionary: ClaimDict;
}) {
  return signedBalances ? (
    <ClaimTokenBalances
      address={address}
      balances={signedBalances}
      claimed={claimed}
      dictionary={dictionary}
    />
  ) : (
    formattedAmount
  );
}

function ClaimUnavailable({
  awaitingUpgrade,
  dictionary,
}: { awaitingUpgrade: boolean; dictionary: ClaimDict }) {
  return (
    <span className="text-warning">
      {dictionary(awaitingUpgrade ? 'dialog.upgradePending' : 'dialog.noSignedAmount')}
    </span>
  );
}
