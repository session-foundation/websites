import { useWallet } from '@session/wallet/hooks/useWallet';
import { useEffect, useMemo, useState } from 'react';
import type {
  Abi,
  Address,
  ContractFunctionArgs,
  ContractFunctionName,
  SimulateContractErrorType,
  TransactionExecutionErrorType,
} from 'viem';
import { useSimulateContract, useWaitForTransactionReceipt, useWriteContract } from 'wagmi';
import type { WriteContractErrorType } from 'wagmi/actions';
import { type ContractAbis, Contracts } from '../abis';
import { type ContractName, addresses, isValidChainId } from '../constants';
import { useEstimateContractFee } from './useEstimateContractFee';

export type GenericContractStatus = 'error' | 'pending' | 'success';

export type SimulateContractStatus = GenericContractStatus;
export type TransactionContractStatus = GenericContractStatus;
export type WriteContractStatus = GenericContractStatus | 'idle';

export type WriteContractFunction<Args> = (args?: Args) => void;

export type ContractWriteQueryProps = {
  transactionData: unknown;
  /** Execute getting the fee estimation for the contract write */
  estimateContractWriteFee: () => void;
  /** Re-fetch the gas price and units of gas needed to write the contract */
  refetchContractWriteFeeEstimate: () => void;
  /** Reset the contract write query */
  resetContract: () => void;
  /** The amount of gas to make the contract write */
  gasAmount: bigint | null;
  /** The current price of gas */
  gasPrice: bigint | null;
  /** The estimated fee to write to the contract */
  fee: bigint | null;
  /** Status of the contract simulation */
  simulateStatus: SimulateContractStatus;
  /** Status of the contract write */
  writeStatus: WriteContractStatus;
  /** Status of the contract transaction */
  transactionStatus: TransactionContractStatus;
  /** Status of the whole contract call */
  contractCallStatus: WriteContractStatus;
  /** Contract simulation error */
  simulateError: Error | SimulateContractErrorType | null;
  /** Contract write error */
  writeError: Error | WriteContractErrorType | null;
  /** Contract transaction error */
  transactionError: Error | TransactionExecutionErrorType | null;
  /** Estimate fee status */
  estimateFeeStatus: WriteContractStatus;
  /** Estimate fee error */
  estimateFeeError: Error | null;
  /** If the simulation is enabled */
  simulateEnabled: boolean;
};

export type UseContractWrite<Args> = ContractWriteQueryProps & {
  /** Simulate the contract write then write to the contract if the simulation is successful */
  simulateAndWriteContract: WriteContractFunction<Args>;
  writeContractWithoutSimulating: WriteContractFunction<Args>;
};

export function useContractWriteQuery<
  T extends ContractName,
  C extends ContractAbis[T],
  FName extends ContractFunctionName<C, 'nonpayable' | 'payable'>,
  Args extends ContractFunctionArgs<C, 'nonpayable' | 'payable', FName>,
>({
  contract,
  functionName,
  args,
  addressOverride,
  enabled,
}: {
  contract: T;
  args?: Args;
  functionName: FName;
  addressOverride?: Address | null;
  /** False holds the fee estimate back, for a call that another one stands in for. */
  enabled?: boolean;
}): UseContractWrite<Args> {
  const { config, chainId } = useWallet();
  const [simulateEnabled, setSimulateEnabled] = useState<boolean>(false);
  const [overrideContractArgs, setOverrideContractArgs] = useState<Args | undefined>();
  const [simulateStatusOverride, setSimulateStatusOverride] =
    useState<GenericContractStatus | null>(null);
  // Each call to send counts once: a retry finds the earlier simulation cached, unchanged, and still
  // has to send.
  const [sendsRequested, setSendsRequested] = useState(0);

  const contractArgs = overrideContractArgs ?? args;

  const {
    data: hash,
    error: writeError,
    status: writeStatus,
    writeContract,
    reset,
  } = useWriteContract({ config });

  const {
    error: transactionError,
    status: transactionStatus,
    data: transactionData,
  } = useWaitForTransactionReceipt({
    config,
    hash,
  });

  const abi = useMemo(() => Contracts[contract] as Abi, [contract]);
  const contractAddress = useMemo(
    () => (isValidChainId(chainId) ? addresses[contract][chainId] : undefined),
    [contract, chainId]
  );

  const address = addressOverride ?? contractAddress;

  const {
    data,
    status: simulateStatusRaw,
    error: simulateError,
    refetch: refetchRaw,
  } = useSimulateContract({
    address,
    abi,
    functionName,
    args: contractArgs as ContractFunctionArgs,
    chainId,
    config,
    query: {
      enabled: simulateEnabled,
      refetchOnWindowFocus: false,
    },
  });

  const refetchSimulate = async () => {
    if (simulateEnabled) {
      setSimulateStatusOverride('pending');
      await refetchRaw();
      setSimulateStatusOverride(null);
    }
  };

  const simulateStatus = useMemo(
    () => simulateStatusOverride ?? simulateStatusRaw,
    [simulateStatusOverride, simulateStatusRaw]
  );

  const {
    getGasAmount,
    gasAmount,
    gasPrice,
    fee,
    status: estimateFeeStatus,
    error: estimateFeeError,
  } = useEstimateContractFee({
    contract,
    functionName,
    args: contractArgs,
    enabled,
  });

  const estimateContractWriteFee = getGasAmount;
  const refetchContractWriteFeeEstimate = getGasAmount;

  const simulateAndWriteContract: WriteContractFunction<Args> = (argsOverride) => {
    if (argsOverride) setOverrideContractArgs(argsOverride);

    setSimulateEnabled(true);
    setSendsRequested((n) => n + 1);

    void refetchSimulate();
  };

  const writeContractWithoutSimulating: WriteContractFunction<Args> = (args) => {
    if (args) setOverrideContractArgs(args);

    if (!address) throw new Error('Contract address is not defined');

    writeContract({
      address,
      abi,
      functionName,
      args: contractArgs as ContractFunctionArgs,
      chainId,
    });
  };

  const resetContract = () => {
    setSimulateEnabled(false);
    reset();
  };

  const contractCallStatus = useMemo(() => {
    if (!simulateEnabled) return 'idle';
    if (simulateStatus === 'error' || writeStatus === 'error' || transactionStatus === 'error') {
      return 'error';
    }
    if (
      simulateStatus === 'success' &&
      writeStatus === 'success' &&
      transactionStatus === 'success'
    ) {
      return 'success';
    }
    return 'pending';
  }, [simulateEnabled, simulateStatus, writeStatus, transactionStatus]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: only want to trigger on success, once per send
  useEffect(() => {
    if (simulateStatus === 'success' && data?.request && sendsRequested > 0) {
      writeContract(data.request);
    }
  }, [simulateStatus, data?.request, sendsRequested]);

  return {
    simulateAndWriteContract,
    writeContractWithoutSimulating,
    estimateContractWriteFee,
    refetchContractWriteFeeEstimate,
    resetContract,
    transactionData,
    fee,
    gasAmount,
    gasPrice,
    simulateStatus,
    writeStatus,
    transactionStatus,
    contractCallStatus,
    simulateError,
    writeError,
    transactionError,
    estimateFeeStatus,
    estimateFeeError,
    simulateEnabled,
  };
}
