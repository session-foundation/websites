import { useMemo } from 'react';
import type { Address, ContractFunctionArgs, ContractFunctionName } from 'viem';
import type { ContractAbis } from '../abis';
import type { ContractName } from '../constants';
import { feeOf } from '../fees';
import { useContractWriteGasQuery } from './useContractWriteGasQuery';
import type { WriteContractStatus } from './useContractWriteQuery';
import { useGasPrice } from './useGasPrice';

export const useEstimateContractFee = <
  T extends ContractName,
  C extends ContractAbis[T],
  FName extends ContractFunctionName<C, 'nonpayable' | 'payable'>,
  Args extends ContractFunctionArgs<C, 'nonpayable' | 'payable', FName>,
>({
  contract,
  args,
  functionName,
  addressOverride,
  enabled,
}: {
  contract: T;
  args?: Args;
  functionName: FName;
  addressOverride?: Address | null;
  /** False holds the estimate back, for a call whose arguments aren't known yet. */
  enabled?: boolean;
}) => {
  const { gasPrice, error: gasPriceError, status: gasPriceStatus } = useGasPrice();

  const {
    gasAmount,
    getGasAmount,
    error: gasAmountError,
    status: gasAmountStatus,
  } = useContractWriteGasQuery({
    contract,
    functionName,
    args,
    addressOverride,
    enabled,
  });

  const fee = useMemo(() => feeOf(gasAmount, gasPrice), [gasAmount, gasPrice]);

  const error = gasPriceError || gasAmountError;

  const status: WriteContractStatus = useMemo(() => {
    if (error) return 'error';
    if (gasPriceStatus === 'success' && gasAmountStatus === 'success') return 'success';
    return gasPriceStatus === 'success' ? 'pending' : 'idle';
  }, [error, gasPriceStatus, gasAmountStatus]);

  return { fee, getGasAmount, gasAmount, gasPrice, status, error };
};
