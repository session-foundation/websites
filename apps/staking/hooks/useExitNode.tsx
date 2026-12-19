import {
  formatAndHandleLocalizedContractErrorMessages,
  parseContractStatusToProgressStatus,
} from '@/lib/contracts';
import { useRemoveBLSPublicKeyWithSignature } from '@session/contracts/hooks/ServiceNodeRewards';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

type UseExitNodeParams = {
  /** Only in a BN254 exit signature's answer: after the switch to BLS12-381 the node is named by `nodePubKey` */
  blsPubKey?: string | null;
  nodePubKey: string;
  timestamp: number;
  blsSignature: string;
  excludedSigners?: Array<bigint>;
};

export default function useExitNode({
  blsPubKey,
  nodePubKey,
  timestamp,
  blsSignature,
  excludedSigners,
}: UseExitNodeParams) {
  const dict = useTranslations('nodeCard.staked.requestExit.dialog.stage');
  const dictGeneral = useTranslations('general');

  const {
    removeBLSPublicKeyWithSignature,
    fee,
    gasAmount,
    gasPrice,
    estimateContractWriteFee,
    contractCallStatus,
    simulateError,
    writeError,
    transactionError,
    simulateEnabled,
    resetContract,
  } = useRemoveBLSPublicKeyWithSignature({
    blsPubKey,
    nodePubKey,
    timestamp,
    blsSignature,
    excludedSigners,
  });

  const errorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'arbitrum',
        dict,
        dictGeneral,
        simulateError,
        writeError,
        transactionError,
      }),
    [simulateError, writeError, transactionError, dict, dictGeneral]
  );

  const status = useMemo(
    () => parseContractStatusToProgressStatus(contractCallStatus),
    [contractCallStatus]
  );

  return {
    removeBLSPublicKeyWithSignature,
    fee,
    gasAmount,
    gasPrice,
    estimateContractWriteFee,
    simulateEnabled,
    resetContract,
    errorMessage,
    status,
  };
}
