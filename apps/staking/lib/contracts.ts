import { getContractErrorName } from '@session/contracts';
import type {
  GenericContractStatus,
  WriteContractStatus,
} from '@session/contracts/hooks/useContractWriteQuery';
import { toast } from '@session/ui/lib/toast';
import { PROGRESS_STATUS } from '@session/ui/motion/progress';
import type { useTranslations } from 'next-intl';
import type {
  SimulateContractErrorType,
  TransactionExecutionErrorType,
  WriteContractErrorType,
} from 'viem';

/**
 * Formats a localized contract error message based on the error type and the dictionary.
 * @param dictionary - The dictionary to use for localization.
 * @param dictGeneral - The general dictionary to use for localization.
 * @param errorGroupDictKey - The error group dictionary key to use for localization.
 * @param error - The error to format.
 * @returns The formatted error message.
 */
export const formatLocalizedContractErrorMessage = ({
  dict,
  dictGeneral,
  errorGroupDictKey,
  error,
  values,
}: {
  dict: ReturnType<typeof useTranslations>;
  dictGeneral: ReturnType<typeof useTranslations<'general'>>;
  errorGroupDictKey: string;
  error: Error | SimulateContractErrorType | WriteContractErrorType | TransactionExecutionErrorType;
  /** Values for the messages' placeholders, such as the token a stake is in. */
  values?: Record<string, string>;
}) => {
  const parsedName = getContractErrorName(error);
  const dictKey = `${errorGroupDictKey}.errors.${parsedName}`;

  /** @ts-expect-error -- the `.has` check makes this fine */
  let reason = dict.has(dictKey) ? dict(dictKey, values) : null;

  if (!reason) {
    const generalKey = `error.${parsedName}`;
    /** @ts-expect-error -- the `.has` check makes this fine */
    reason = dictGeneral.has(generalKey) ? dictGeneral(generalKey, values) : null;
  }

  if (!reason) {
    reason = parsedName;
  }

  /** @ts-expect-error -- This key should exist, but this logs an error and returns the key if it doesn't */
  return dict(`${errorGroupDictKey}.errorTemplate`, { ...values, reason });
};

/**
 * Formats a localized contract error messages based on the error types and the dictionary. This issued for all contract errors from a single contract lifecycle.
 * @param dict - The dictionary to use for localization.
 * @param dictGeneral - The general dictionary to use for localization.
 * @param errorGroupDictKey - The error group dictionary key to use for localization.
 * @param simulateError - The simulate error to format.
 * @param writeError - The write error to format.
 * @param transactionError - The transaction error to format.
 * @returns The formatted error message.
 */
export const formatAndHandleLocalizedContractErrorMessages = ({
  dict,
  dictGeneral,
  errorGroupDictKey,
  simulateError,
  writeError,
  transactionError,
  values,
}: {
  dict: ReturnType<typeof useTranslations>;
  dictGeneral: ReturnType<typeof useTranslations<'general'>>;
  errorGroupDictKey: string;
  simulateError?: SimulateContractErrorType | Error | null;
  writeError?: WriteContractErrorType | Error | null;
  transactionError?: TransactionExecutionErrorType | Error | null;
  values?: Record<string, string>;
}) => {
  if (simulateError) {
    toast.handleError(simulateError);
    return formatLocalizedContractErrorMessage({
      dict,
      dictGeneral,
      errorGroupDictKey,
      error: simulateError,
      values,
    });
  }

  if (writeError) {
    toast.handleError(writeError);
    return formatLocalizedContractErrorMessage({
      dict,
      dictGeneral,
      errorGroupDictKey,
      error: writeError,
      values,
    });
  }

  if (transactionError) {
    toast.handleError(transactionError);
    return formatLocalizedContractErrorMessage({
      dict,
      dictGeneral,
      errorGroupDictKey,
      error: transactionError,
      values,
    });
  }
  return dictGeneral('unknownError');
};

/**
 * Parses the contract status to a progress status.
 * @param contractStatus - The contract status to parse.
 * @returns The progress status.
 * {@link PROGRESS_STATUS}
 */
export const parseContractStatusToProgressStatus = (
  contractStatus: GenericContractStatus | WriteContractStatus
) => {
  switch (contractStatus) {
    case 'error':
      return PROGRESS_STATUS.ERROR;

    case 'pending':
      return PROGRESS_STATUS.PENDING;

    case 'success':
      return PROGRESS_STATUS.SUCCESS;

    default:
      return PROGRESS_STATUS.IDLE;
  }
};
