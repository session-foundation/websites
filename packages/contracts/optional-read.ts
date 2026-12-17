import {
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  ExecutionRevertedError,
} from 'viem';

/**
 * Whether a read failed because the deployment has no such function: it reverted or returned nothing.
 * A node reports a revert without data either as a contract revert or as a plain execution revert.
 */
export const isMissingFunction = (error: unknown) =>
  error instanceof BaseError &&
  !!error.walk(
    (e) =>
      e instanceof ContractFunctionRevertedError ||
      e instanceof ContractFunctionZeroDataError ||
      e instanceof ExecutionRevertedError
  );

/**
 * Runs a read of a view function that a deployment from before an upgrade doesn't have: `null` when
 * it is missing. Any other failure is thrown, so a failed request is never taken for a missing
 * function.
 */
export async function readIfImplemented<T>(read: () => Promise<T>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (isMissingFunction(error)) return null;
    throw error;
  }
}
