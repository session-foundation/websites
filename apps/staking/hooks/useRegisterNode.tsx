'use client';
import { useGatedToken } from '@/components/StakingTokenGate';
import {
  formatAndHandleLocalizedContractErrorMessages,
  parseContractStatusToProgressStatus,
} from '@/lib/contracts';
import { addresses, isValidChainId } from '@session/contracts';
import {
  type UseAddBlsPubKeyParams,
  useAddBLSPubKey,
} from '@session/contracts/hooks/ServiceNodeRewards';
import { useProxyApproval } from '@session/contracts/hooks/Token';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

export type NodeRegistrationBasicParams = {
  blsPubKey: string;
  blsSignature: string;
  nodePubKey: string;
  userSignature: string;
};

export type UseRegisterNodeParams = Omit<UseAddBlsPubKeyParams, 'fee'> & {
  /** The token to approve and stake */
  tokenAddress: Address;
};

/**
 * Hook to register a node.
 * @param blsPubKey - The BLS public key of the node.
 * @param blsSignature - The BLS signature of the node.
 * @param nodePubKey - The node public key.
 * @param userSignature - The user signature.
 * @param contributors - The contributors.
 */
export default function useRegisterNode({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  bls381,
  contributors,
  lane,
  tokenAddress,
}: UseRegisterNodeParams) {
  const [enabled, setEnabled] = useState<boolean>(false);
  const { chainId } = useWallet();

  const dict = useTranslations('actionModules.registration.submitSolo');
  const dictGeneral = useTranslations('general');
  const { symbol: tokenSymbol } = useGatedToken();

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
    contractAddress: isValidChainId(chainId) ? addresses.ServiceNodeRewards[chainId] : null,
    tokenAmount: contributors[0].stakedAmount,
    gcTime: Number.POSITIVE_INFINITY,
    tokenAddress,
  });

  const {
    addBLSPubKey,
    contractCallStatus: addBLSStatusRaw,
    simulateError: addBLSSimulateError,
    writeError: addBLSWriteError,
    transactionError: addBLSTransactionError,
  } = useAddBLSPubKey({
    blsPubKey,
    blsSignature,
    nodePubKey,
    userSignature,
    bls381,
    contributors,
    lane,
  });

  const registerAndStake = () => {
    setEnabled(true);
    approve();
  };

  const resetRegisterAndStake = () => {
    if (addBLSStatusRaw !== 'idle') return;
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

  const addBLSErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'arbitrum',
        values: { tokenSymbol },
        dict,
        dictGeneral,
        simulateError: addBLSSimulateError,
        writeError: addBLSWriteError,
        transactionError: addBLSTransactionError,
      }),
    [addBLSSimulateError, addBLSWriteError, addBLSTransactionError, dict, dictGeneral, tokenSymbol]
  );

  const allowanceReadStatus = useMemo(
    () => parseContractStatusToProgressStatus(readStatus),
    [readStatus]
  );

  const approveWriteStatus = useMemo(
    () => parseContractStatusToProgressStatus(approveWriteStatusRaw),
    [approveWriteStatusRaw]
  );

  const addBLSStatus = useMemo(
    () => parseContractStatusToProgressStatus(addBLSStatusRaw),
    [addBLSStatusRaw]
  );

  // NOTE: Automatically triggers the write stage once the approval has succeeded
  // biome-ignore lint/correctness/useExhaustiveDependencies: Only trigger on success
  useEffect(() => {
    if (enabled && approveWriteStatusRaw === 'success') {
      addBLSPubKey();
    }
  }, [enabled, approveWriteStatusRaw]);

  return {
    registerAndStake,
    resetRegisterAndStake,
    allowanceReadStatus,
    approveWriteStatus,
    approveErrorMessage,
    addBLSErrorMessage,
    addBLSStatus,
    enabled,
    approveWriteError,
    approveSimulateError,
    approveTransactionError,
    addBLSSimulateError,
    addBLSWriteError,
    addBLSTransactionError,
  };
}
