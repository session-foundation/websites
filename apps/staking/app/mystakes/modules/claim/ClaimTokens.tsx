import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import {
  ClaimReceipts,
  useClaimReceipt,
  usePaidText,
} from '@/app/mystakes/modules/claim/ClaimReceipt';
import { ClaimTokenRows } from '@/app/mystakes/modules/claim/ClaimTokenBalances';
import { ActionModuleRow } from '@/components/ActionModule';
import { ActionModuleFeeAccordionRow } from '@/components/ActionModuleFeeAccordionRow';
import { useFormattedTokenAmounts } from '@/components/TokenAmounts';
import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import { WizardSectionDescription } from '@/components/Wizard';
import useClaimRewards, { claimRewardsArgsFromSignature } from '@/hooks/useClaimRewards';
import { useNetworkBalances } from '@/hooks/useNetworkBalances';
import { useNetworkFeeFormula } from '@/hooks/useNetworkFeeFormula';
import {
  DYNAMIC_MODULE,
  HANDRAIL_THRESHOLDS,
  SIGNIFICANT_FIGURES,
  TICKER,
  URL,
} from '@/lib/constants';
import { useActiveVestingContractAddress } from '@/providers/vesting-provider';
import { ButtonDataTestId, SpecialDataTestId } from '@/testing/data-test-ids';
import { sumKnown } from '@session/contracts/fees';
import {
  announceTokenBalancesChanged,
  useStakingTokens,
  useTokenInfo,
} from '@session/contracts/hooks/StakingTokens';
import { formatSENTBigInt } from '@session/contracts/hooks/Token';
import type { BlsRewardsSignatureResponse } from '@session/staking-api-js/schema';
import { toast } from '@session/ui/lib/toast';
import { PROGRESS_STATUS, Progress } from '@session/ui/motion/progress';
import { AlertDialogFooter } from '@session/ui/ui/alert-dialog';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Address, Hash } from 'viem';

/**
 * The claim button's label for screen readers: what it claims, in every token from the hard fork. Before
 * the hard fork, once a claim is through (`claimed`), nothing is left for it to claim.
 */
const claimButtonAria = (
  dictionary: ClaimDict,
  multiToken: boolean,
  claimed: boolean,
  tokenAmount: string,
  fee: string | null | undefined
) => {
  if (multiToken) {
    return dictionary('dialog.buttons.submitAllAria', {
      tokenAmount,
      gasAmount: fee ?? `0 ${TICKER.ETH}`,
    });
  }
  return claimed
    ? dictionary('dialog.nothingLeft')
    : dictionary('dialog.buttons.submitAria', { tokenAmount, gasAmount: fee ?? `0 ${TICKER.ETH}` });
};

const isInProgressOrDone = (status: PROGRESS_STATUS) =>
  status === PROGRESS_STATUS.SUCCESS || status === PROGRESS_STATUS.PENDING;

/** Once the balance update is through, the claim's own status decides: a failed claim can be retried. */
const isClaimBusyOrDone = (
  skipUpdateBalance: boolean,
  balance: PROGRESS_STATUS,
  claim: PROGRESS_STATUS
) => isInProgressOrDone(skipUpdateBalance || balance === PROGRESS_STATUS.SUCCESS ? claim : balance);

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
  // What the rows say a claim of all pays now: the backend's totals lag a claim and include what can't
  // be paid yet.
  // Null until every row is read; an empty list means nothing pays now.
  const [claimableNow, setClaimableNow] = useState<Array<{
    token: Address;
    amount: bigint;
  }> | null>(null);
  const formattedClaimableNow = useFormattedTokenAmounts(
    claimableNow ?? [],
    DYNAMIC_MODULE.ROUNDED_DECIMALS
  );
  const claimAllText = signedBalances && claimableNow ? formattedClaimableNow : formattedUnclaimed;
  const unclaimedRewardsAmount = overrideFormattedUnclaimed ?? claimAllText;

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
    inProgress,
    skipUpdateBalance,
    updateRewardsBalanceErrorMessage,
    claimRewardsErrorMessage,
    claimToken,
    claimReceipt,
    resetClaim,
  } = useClaimRewards(claimRewardsArgs ?? undefined);
  // A vesting contract claims every token at once: no claim of one token there.
  const vestingContractAddress = useActiveVestingContractAddress();
  const claimedText = useClaimedText(claimToken, unclaimedRewardsAmount);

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
    fee: sumKnown(updateBalanceFee, claimFee),
    gasAmount: sumKnown(updateBalanceGasAmountEstimate, claimGasAmountEstimate),
    gasPrice: updateBalanceGasPrice ?? claimGasPrice ?? null,
    maximumSignificantDigits: SIGNIFICANT_FIGURES.GAS_FEE_TOTAL,
  });

  const gasPrice = updateBalanceGasPrice ?? claimGasPrice;

  const gasHighShowTooltip = !!(gasPrice && gasPrice > HANDRAIL_THRESHOLDS.GAS_PRICE);

  const handleClick = (token?: Address) => {
    if (claimRewardsArgs) {
      setOverrideFormattedUnclaimed(claimAllText);
      updateBalanceAndClaimRewards(claimRewardsArgs, token);
    }
  };

  // Every token is read and none pays anything now: a claim would cost its fee for nothing.
  const [nothingNow, setNothingNow] = useState(false);
  const isButtonDisabled =
    !claimRewardsArgs ||
    nothingNow ||
    isClaimBusyOrDone(skipUpdateBalance, updateRewardsBalanceStatus, claimRewardsStatus);

  // The next claim waits for the rows to be read again: until then they show what was there before it.
  const { receipts, latest, onRowsRead } = useClaimReceipt(
    claimRewardsStatus,
    claimReceipt,
    claimedText,
    () => {
      setOverrideFormattedUnclaimed(null);
      resetClaim();
    }
  );

  // What the claim paid, which the claim limits and the contract's funds can hold below what was owed.
  const paidText = usePaidText(latest);
  const toasted = useRef<Hash | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per claim, when its amounts are read
  useEffect(() => {
    if (!latest || !paidText || toasted.current === latest.hash) return;
    toasted.current = latest.hash;
    toast.success(dictionary('dialog.successToast', { tokenAmount: paidText }));
  }, [latest?.hash, paidText]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: Only trigger on status changes
  useEffect(() => {
    if (claimRewardsStatus === PROGRESS_STATUS.SUCCESS) {
      announceTokenBalancesChanged();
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
        <ClaimReceipts receipts={receipts} dictionary={dictionary} />
        <ClaimAmounts
          address={address}
          signedBalances={signedBalances}
          formattedAmount={unclaimedRewardsAmount}
          refreshFor={latest?.hash}
          onRefreshed={onRowsRead}
          onClaimableNow={(now) => {
            setClaimableNow(now);
            setNothingNow(!now.length);
          }}
          onClaim={handleClick}
          perToken={!vestingContractAddress}
          claimed={claimRewardsStatus === PROGRESS_STATUS.SUCCESS}
          disabled={isButtonDisabled}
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
            claimRewardsStatus === PROGRESS_STATUS.SUCCESS,
            unclaimedRewardsAmount,
            feeEstimate
          )}
          className="w-full"
          data-testid={ButtonDataTestId.Claim_Tokens_Submit}
          disabled={isButtonDisabled}
          onClick={() => handleClick()}
        >
          {dictionary(signedBalances ? 'dialog.buttons.submitAll' : 'dialog.buttons.submit')}
        </WalletInteractionButtonWithLocales>
        {inProgress ? (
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
                    tokenAmount: claimedText,
                  }),
                  [PROGRESS_STATUS.PENDING]: dictionary('stage.claim.pending', {
                    tokenAmount: claimedText,
                  }),
                  [PROGRESS_STATUS.SUCCESS]: dictionary('stage.claim.success', {
                    tokenAmount: claimedText,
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

/** What a claim is for, in its progress and its toast: one token's symbol, or every token's amount. */
function useClaimedText(claimToken: Address | null, everyToken: string) {
  const info = useTokenInfo(claimToken);
  return claimToken ? (info?.symbol ?? '') : everyToken;
}

/**
 * Each signed token's row (from the hard fork), with a claim for it alone, or the one SESH amount before
 * it. Before the hard fork a claim (`claimed`) takes all of it: nothing is left until the network signs
 * a new amount.
 */
function ClaimAmounts({
  address,
  signedBalances,
  formattedAmount,
  refreshFor,
  onRefreshed,
  onClaimableNow,
  onClaim,
  perToken,
  claimed,
  disabled,
  dictionary,
}: {
  address: Address;
  signedBalances?: Array<{ token: Address; amount: bigint }>;
  formattedAmount: string;
  refreshFor?: Hash;
  onRefreshed: (claim: Hash) => void;
  onClaimableNow: (now: Array<{ token: Address; amount: bigint }>) => void;
  onClaim: (token: Address) => void;
  perToken: boolean;
  claimed: boolean;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  if (!signedBalances && claimed) {
    return (
      <span className="text-sm" data-testid={SpecialDataTestId.Claim_Nothing_Left}>
        {dictionary('dialog.nothingLeft')}
      </span>
    );
  }
  return signedBalances ? (
    <ClaimTokenRows
      address={address}
      balances={signedBalances}
      refreshFor={refreshFor}
      onRefreshed={onRefreshed}
      onClaimableNow={onClaimableNow}
      onClaim={perToken ? onClaim : undefined}
      disabled={disabled}
      dictionary={dictionary}
    />
  ) : (
    <ActionModuleRow
      label={dictionary('dialog.amountClaimable')}
      tooltip={dictionary('dialog.amountClaimableTooltip')}
    >
      {formattedAmount}
    </ActionModuleRow>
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
