'use client';

import { getContractErrorName } from '@session/contracts';
import {
  type UpdateRewardsBalanceArgs,
  type UpdateRewardsBalancesArgs,
  useClaimRewardsQuery,
  useClaimTokenRewardsQuery,
  useUpdateRewardsBalanceQuery,
  useUpdateRewardsBalancesQuery,
} from '@session/contracts/hooks/ServiceNodeRewards';
import type { BlsRewardsSignature } from '@session/staking-api-js/schema';
import { PROGRESS_STATUS } from '@session/ui/motion/progress';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Address, TransactionReceipt } from 'viem';

import {
  formatAndHandleLocalizedContractErrorMessages,
  parseContractStatusToProgressStatus,
} from '@/lib/contracts';
import { useActiveVestingContractAddress } from '@/providers/vesting-provider';

/** A signed SESH amount (before the hard fork), or the signed balances of every reward token. */
export type ClaimRewardsArgs = UpdateRewardsBalanceArgs | UpdateRewardsBalancesArgs;

const isMultiToken = (args?: ClaimRewardsArgs): args is UpdateRewardsBalancesArgs =>
  !!args && 'balances' in args;

/** The balance update a network signature allows, or null when it carries no amount. */
export function claimRewardsArgsFromSignature(
  address: Address,
  signature: BlsRewardsSignature
): ClaimRewardsArgs | null {
  const common = {
    address,
    blsSignature: signature.signature,
    excludedSigners: signature.non_signer_indices,
  };
  if (signature.balances) {
    return {
      ...common,
      balances: signature.balances.map(({ token, amount }) => ({
        token: token as Address,
        amount,
      })),
    };
  }
  return signature.amount !== undefined ? { ...common, rewards: signature.amount } : null;
}

/**
 * Hook to claim rewards. This executes the claim rewards flow:
 * 1. Updates the rewards balance: one SESH amount, or every token's balance from the hard fork
 * 2. Claims the rewards, of every token, or of one token when the claim names it
 * @param defaultArgs - The default arguments for the hook. @see {@link ClaimRewardsArgs}
 * @returns The claim rewards hook.
 */
export default function useClaimRewards(defaultArgs?: ClaimRewardsArgs) {
  const [enabled, setEnabled] = useState<boolean>(false);
  // Bumped on each click, so a claim retried after a failure, or for another token, is sent again.
  const [request, setRequest] = useState(0);
  const [skipUpdateBalance, setSkipUpdateBalance] = useState<boolean>(false);
  // The token a claim of one token is for; null claims every token.
  const [claimToken, setClaimToken] = useState<Address | null>(null);

  const stageDictKey = 'modules.claim.stage' as const;
  const dict = useTranslations(stageDictKey);
  const dictGeneral = useTranslations('general');

  const vestingContractAddress = useActiveVestingContractAddress();

  const multiToken = isMultiToken(defaultArgs);
  // Only the query with default args estimates its gas, so the other one stays idle.
  const singleTokenQuery = useUpdateRewardsBalanceQuery(multiToken ? undefined : defaultArgs);
  const multiTokenQuery = useUpdateRewardsBalancesQuery(multiToken ? defaultArgs : undefined);
  const {
    fee: updateBalanceFee,
    gasPrice: updateBalanceGasPrice,
    gasAmount: updateBalanceGasAmountEstimate,
    contractCallStatus: updateBalanceContractCallStatus,
    transactionStatus: updateBalanceTransactionStatus,
    estimateFeeError: updateBalanceEstimateFeeError,
    simulateError: updateBalanceSimulateError,
    writeError: updateBalanceWriteError,
    transactionError: updateBalanceTransactionError,
  } = multiToken ? multiTokenQuery : singleTokenQuery;

  const updateBalance = (args: ClaimRewardsArgs) =>
    isMultiToken(args)
      ? multiTokenQuery.updateRewardsBalances(args)
      : singleTokenQuery.updateRewardsBalance(args);

  const claimAll = useClaimRewardsQuery({ vestingContractAddress });
  const claimOne = useClaimTokenRewardsQuery();
  // The fee is the claim of every token's: a claim of one costs about the same.
  const { fee: claimFee, gasPrice: claimGasPrice, gasAmount: claimGasAmountEstimate } = claimAll;
  const {
    contractCallStatus: claimContractCallStatus,
    simulateError: claimSimulateError,
    writeError: claimWriteError,
    transactionError: claimTransactionError,
    transactionData: claimReceipt,
  } = claimToken ? claimOne : claimAll;

  const updateRewardsBalanceStatus = useMemo(
    () => parseContractStatusToProgressStatus(updateBalanceContractCallStatus),
    [updateBalanceContractCallStatus]
  );

  const claimRewardsStatus = useMemo(
    () => parseContractStatusToProgressStatus(claimContractCallStatus),
    [claimContractCallStatus]
  );

  const updateBalanceAndClaimRewards = (args: ClaimRewardsArgs, token?: Address) => {
    setClaimToken(token ?? null);
    setEnabled(true);
    setRequest((n) => n + 1);
    // A balance update that went through stays on chain: a retry only claims again.
    if (!skipUpdateBalance && updateBalanceTransactionStatus !== 'success') {
      updateBalance(args);
    }
  };

  /**
   * Readies another claim once one is through. The balances it updated are on chain, so the next claim
   * skips that step.
   */
  const resetClaim = () => {
    claimOne.resetContract();
    claimAll.resetContract();
    setClaimToken(null);
    setEnabled(false);
    setSkipUpdateBalance(true);
  };

  const updateRewardsBalanceErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'balance',
        dict,
        dictGeneral,
        simulateError: updateBalanceSimulateError,
        writeError: updateBalanceWriteError,
        transactionError: updateBalanceTransactionError,
      }),
    [
      updateBalanceSimulateError,
      updateBalanceWriteError,
      updateBalanceTransactionError,
      dict,
      dictGeneral,
    ]
  );

  const claimRewardsErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'claim',
        dict,
        dictGeneral,
        simulateError: claimSimulateError,
        writeError: claimWriteError,
        transactionError: claimTransactionError,
      }),
    [claimSimulateError, claimWriteError, claimTransactionError, dict, dictGeneral]
  );

  // The update can be found unneeded after the click, and found so again once it went through: one claim per click.
  const claimedRequest = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each request, once its balance update is through or skipped
  useEffect(() => {
    if (claimedRequest.current === request) return;
    if (enabled && (skipUpdateBalance || updateBalanceTransactionStatus === 'success')) {
      claimedRequest.current = request;
      if (claimToken) claimOne.claimTokenRewards(claimToken);
      else claimAll.claimRewards();
    }
  }, [request, skipUpdateBalance, updateBalanceTransactionStatus]);

  useEffect(() => {
    // If the gas estimation fails with the RecipientRewardsTooLow error, we can skip the update balance step
    if (
      updateBalanceEstimateFeeError &&
      getContractErrorName(updateBalanceEstimateFeeError) === 'RecipientRewardsTooLow'
    ) {
      setSkipUpdateBalance(true);
    }
  }, [updateBalanceEstimateFeeError]);

  return {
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
    /** Started and not through yet: its steps, or where it failed. */
    inProgress: enabled && claimRewardsStatus !== PROGRESS_STATUS.SUCCESS,
    skipUpdateBalance,
    updateRewardsBalanceErrorMessage,
    claimRewardsErrorMessage,
    claimToken,
    claimReceipt: claimReceipt as TransactionReceipt | undefined,
    resetClaim,
  };
}
