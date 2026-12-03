'use client';

import { useGatedToken } from '@/components/StakingTokenGate';
import {
  formatAndHandleLocalizedContractErrorMessages,
  parseContractStatusToProgressStatus,
} from '@/lib/contracts';
import {
  type UseResetUpdateAndContributeParams,
  useResetUpdateAndContribute,
} from '@session/contracts/hooks/ContractReuse';
import { useProxyApproval } from '@session/contracts/hooks/Token';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

export type UseReuseContractRegistrationParams = UseResetUpdateAndContributeParams & {
  contractAddress: Address;
  /** The token the contract takes */
  tokenAddress: Address;
};

/**
 * A multi-contributor registration on an idle contract of the operator's: approves the contract for the
 * operator's stake, then resets it with this node's keys and terms and contributes, in one transaction.
 */
export default function useReuseContractRegistration(params: UseReuseContractRegistrationParams) {
  const [enabled, setEnabled] = useState(false);
  const dict = useTranslations('actionModules.registration.submitMulti');
  const dictGeneral = useTranslations('general');
  const { symbol: tokenSymbol } = useGatedToken();

  const {
    approve,
    approveWrite,
    resetApprove,
    status: approveStatusRaw,
    readStatus,
    writeError: approveWriteError,
    simulateError: approveSimulateError,
    transactionError: approveTransactionError,
  } = useProxyApproval({
    contractAddress: params.contractAddress,
    tokenAmount: params.amount,
    gcTime: Number.POSITIVE_INFINITY,
    tokenAddress: params.tokenAddress,
  });

  const {
    resetUpdateAndContribute,
    contractCallStatus: reuseStatusRaw,
    simulateError: reuseSimulateError,
    writeError: reuseWriteError,
    transactionError: reuseTransactionError,
  } = useResetUpdateAndContribute(params);

  const register = () => {
    setEnabled(true);
    approve();
  };

  const retry = () => {
    if (approveStatusRaw === 'success') {
      resetUpdateAndContribute();
      return;
    }
    resetApprove();
    approveWrite();
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once the approval has gone through
  useEffect(() => {
    if (enabled && approveStatusRaw === 'success') resetUpdateAndContribute();
  }, [enabled, approveStatusRaw]);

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

  const reuseErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'reuse',
        values: { tokenSymbol },
        dict,
        dictGeneral,
        simulateError: reuseSimulateError,
        writeError: reuseWriteError,
        transactionError: reuseTransactionError,
      }),
    [reuseSimulateError, reuseWriteError, reuseTransactionError, dict, dictGeneral, tokenSymbol]
  );

  return {
    register,
    retry,
    enabled,
    allowanceReadStatus: parseContractStatusToProgressStatus(readStatus),
    approveStatus: parseContractStatusToProgressStatus(approveStatusRaw),
    reuseStatus: parseContractStatusToProgressStatus(reuseStatusRaw),
    approveErrorMessage,
    reuseErrorMessage,
    error:
      reuseTransactionError ??
      reuseWriteError ??
      reuseSimulateError ??
      approveTransactionError ??
      approveWriteError ??
      approveSimulateError,
  };
}
