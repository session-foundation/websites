'use client';

import { useGatedToken } from '@/components/StakingTokenGate';
import {
  formatAndHandleLocalizedContractErrorMessages,
  parseContractStatusToProgressStatus,
} from '@/lib/contracts';
import { useContributeFunds } from '@session/contracts/hooks/ServiceNodeContribution';
import { useContractStakingToken } from '@session/contracts/hooks/StakingTokens';
import { useProxyApproval } from '@session/contracts/hooks/Token';
import type { EthereumAddress } from '@session/util-crypto/keys';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

export type UseContributeStakeToOpenNodeParams = {
  stakeAmount: bigint;
  beneficiary: EthereumAddress;
  contractAddress: EthereumAddress | null;
};

/**
 * Hook to contribute to a multicontributor contract.
 * @param stakeAmount - The amount of stake to contribute.
 * @param beneficiary - The rewards beneficiary address.
 * @param contractAddress - The contract address to contribute to.
 * @returns The contribute stake to open node hook.
 */
export default function useContributeStakeToOpenNode({
  stakeAmount,
  beneficiary,
  contractAddress,
}: UseContributeStakeToOpenNodeParams) {
  const [enabled, setEnabled] = useState<boolean>(false);

  const dict = useTranslations('actionModules.registration.submitMulti');
  const dictGeneral = useTranslations('general');
  const { symbol: tokenSymbol } = useGatedToken();

  const { token } = useContractStakingToken(contractAddress);

  const {
    approve,
    approveWrite,
    resetApprove,
    status: approveWriteStatusRaw,
    readStatus,
    writeError: approveWriteError,
    simulateError: approveSimulateError,
    transactionError: approveTransactionError,
  } = useProxyApproval({
    contractAddress,
    tokenAmount: stakeAmount,
    gcTime: Number.POSITIVE_INFINITY,
    tokenAddress: token?.address,
  });

  const {
    contributeFunds,
    contractCallStatus: contributeFundsStatusRaw,
    simulateError: contributeFundsSimulateError,
    writeError: contributeFundsWriteError,
    transactionError: contributeFundsTransactionError,
    transactionData: contributeFundsReceipt,
  } = useContributeFunds({
    amount: stakeAmount,
    beneficiary,
  });

  const contributeStake = () => {
    setEnabled(true);
    approve();
  };

  const resetContributeStake = () => {
    if (contributeFundsStatusRaw !== 'idle') return;
    setEnabled(false);
    resetApprove();
    approveWrite();
  };

  const approveErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'approve',
        values: { tokenSymbol },
        dict,
        dictGeneral,
        simulateError: approveSimulateError,
        writeError: approveWriteError,
        transactionError: approveTransactionError,
      }),
    [
      approveSimulateError,
      approveWriteError,
      approveTransactionError,
      dict,
      dictGeneral,
      tokenSymbol,
    ]
  );

  const contributeFundsErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'contribute',
        values: { tokenSymbol },
        dict,
        dictGeneral,
        simulateError: contributeFundsSimulateError,
        writeError: contributeFundsWriteError,
        transactionError: contributeFundsTransactionError,
      }),
    [
      contributeFundsSimulateError,
      contributeFundsWriteError,
      contributeFundsTransactionError,
      dict,
      dictGeneral,
      tokenSymbol,
    ]
  );

  const allowanceReadStatus = useMemo(
    () => parseContractStatusToProgressStatus(readStatus),
    [readStatus]
  );

  const approveWriteStatus = useMemo(
    () => parseContractStatusToProgressStatus(approveWriteStatusRaw),
    [approveWriteStatusRaw]
  );

  const contributeFundsStatus = useMemo(
    () => parseContractStatusToProgressStatus(contributeFundsStatusRaw),
    [contributeFundsStatusRaw]
  );

  // NOTE: Automatically triggers the write stage once the approval has succeeded
  // biome-ignore lint/correctness/useExhaustiveDependencies: Only trigger success or address change
  useEffect(() => {
    if (enabled && approveWriteStatusRaw === 'success' && contractAddress) {
      contributeFunds(contractAddress);
    }
  }, [enabled, approveWriteStatusRaw, contractAddress]);

  return {
    contributeStake,
    resetContributeStake,
    allowanceReadStatus,
    approveWriteStatus,
    approveErrorMessage,
    contributeFundsErrorMessage,
    contributeFundsStatus,
    enabled,
    approveWriteError,
    approveSimulateError,
    approveTransactionError,
    contributeFundsSimulateError,
    contributeFundsWriteError,
    contributeFundsTransactionError,
    contributeFundsReceipt,
  };
}
