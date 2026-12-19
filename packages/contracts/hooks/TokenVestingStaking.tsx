import { useMemo, useState } from 'react';
import { type Address, type TransactionReceipt, parseEventLogs } from 'viem';
import { ServiceNodeContributionFactoryAbi } from '../abis';
import {
  type Bls381Registration,
  type UseAddBLSPubKeyReturn,
  type UseAddBlsPubKeyParams,
  encodeAddBls381PubKeyArgs,
  encodeAddBlsPubKeyArgs,
} from './ServiceNodeRewards';
import { type ContractWriteQueryProps, useContractWriteQuery } from './useContractWriteQuery';
import { useEstimateContractFee } from './useEstimateContractFee';

export type TransferBeneficiary = ContractWriteQueryProps & {
  /** Transfer beneficiary */
  transferBeneficiary: (params: [Address]) => void;
};

export function useTransferBeneficiaryQuery(contractAddress: Address): TransferBeneficiary {
  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'TokenVestingStaking',
    functionName: 'transferBeneficiary',
    addressOverride: contractAddress,
  });

  return {
    transferBeneficiary: simulateAndWriteContract,
    ...rest,
  };
}

// A vesting contract stakes the SESH it holds: it has no lane to choose.
export type UseVestingAddBlsPubKeyParams = Omit<UseAddBlsPubKeyParams, 'contributors' | 'lane'> & {
  rewardsAddress: Address;
  vestingContractAddress: Address;
};

/** Before the switch to BLS12-381 only: the switched rewards contract refuses BN254 `addBLSPublicKey`. */
export function useVestingAddBLSPubKey({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee = 0,
  rewardsAddress,
  vestingContractAddress,
}: UseVestingAddBlsPubKeyParams): UseAddBLSPubKeyReturn {
  const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = useMemo(() => {
    return encodeAddBlsPubKeyArgs({
      blsPubKey,
      blsSignature,
      nodePubKey,
      userSignature,
      fee,
    });
  }, [blsPubKey, blsSignature, nodePubKey, userSignature, fee]);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'TokenVestingStaking',
    functionName: 'addBLSPublicKey',
    args: [encodedBlsPubKey, encodedBlsSignature, encodedNodeParams, rewardsAddress],
    addressOverride: vestingContractAddress,
  });

  return {
    addBLSPubKey: simulateAndWriteContract,
    ...rest,
  };
}

export function useVestingAddBLSPubKeyFeeEstimate({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  fee = 0,
  rewardsAddress,
  vestingContractAddress,
}: UseVestingAddBlsPubKeyParams) {
  const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = useMemo(() => {
    return encodeAddBlsPubKeyArgs({
      blsPubKey,
      blsSignature,
      nodePubKey,
      userSignature,
      fee,
    });
  }, [blsPubKey, blsSignature, nodePubKey, userSignature, fee]);

  return useEstimateContractFee({
    contract: 'TokenVestingStaking',
    functionName: 'addBLSPublicKey',
    args: [encodedBlsPubKey, encodedBlsSignature, encodedNodeParams, rewardsAddress],
    addressOverride: vestingContractAddress,
  });
}

export type UseVestingDeploySoloContractParams = {
  bls381?: Bls381Registration;
  nodePubKey: string;
  fee?: number;
  vestingContractAddress: Address;
};

function useDeploySoloContractArgs({
  bls381,
  nodePubKey,
  fee = 0,
  vestingContractAddress,
}: UseVestingDeploySoloContractParams) {
  return useMemo(() => {
    if (!bls381) return undefined;
    const { encodedBlsPubKey, encodedBlsSignature, encodedNodeParams } = encodeAddBls381PubKeyArgs({
      bls381,
      nodePubKey,
      fee,
    });
    // No reserved contributors and no manual finalisation: the vesting contract's contribution fills it.
    return [
      vestingContractAddress,
      encodedBlsPubKey,
      encodedBlsSignature,
      encodedNodeParams,
      [],
      false,
    ] as const;
  }, [bls381, nodePubKey, fee, vestingContractAddress]);
}

export type UseVestingDeploySoloContract = ContractWriteQueryProps & {
  deploySoloContract: () => void;
  /** The contract the deployment opened, once its transaction is mined */
  contractAddress: Address | undefined;
};

/**
 * After the switch to BLS12-381 a vesting contract, which can only call BN254 `addBLSPublicKey`,
 * registers a solo node through a SESH contribution contract: the wallet opens one whose operator is
 * the vesting contract, and the vesting contract's `contributeFunds` fills it, which registers the node.
 */
export function useVestingDeploySoloContract(
  params: UseVestingDeploySoloContractParams
): UseVestingDeploySoloContract {
  const args = useDeploySoloContractArgs(params);
  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'ServiceNodeContributionFactory',
    functionName: 'deployForSESH',
    args,
    enabled: !!args,
  });

  const receipt = rest.transactionData as TransactionReceipt | undefined;
  const contractAddress = useMemo(() => {
    if (!receipt?.logs) return undefined;
    const [event] = parseEventLogs({
      abi: ServiceNodeContributionFactoryAbi,
      eventName: 'NewServiceNodeContributionContractV2',
      logs: receipt.logs,
    });
    return event?.args.contributorContract;
  }, [receipt]);

  return {
    deploySoloContract: simulateAndWriteContract,
    contractAddress,
    ...rest,
  };
}

export function useVestingDeploySoloContractFeeEstimate(
  params: UseVestingDeploySoloContractParams
) {
  const args = useDeploySoloContractArgs(params);
  return useEstimateContractFee({
    contract: 'ServiceNodeContributionFactory',
    functionName: 'deployForSESH',
    args,
    enabled: !!args,
  });
}

export type UseVestingReleaseParams = {
  vestingContractAddress: Address;
  tokenAddress: Address;
};

export function useVestingRelease({
  vestingContractAddress,
  tokenAddress,
}: UseVestingReleaseParams) {
  return useContractWriteQuery({
    contract: 'TokenVestingStaking',
    functionName: 'release',
    args: [tokenAddress],
    addressOverride: vestingContractAddress,
  });
}

export type UseContributeFunds = ContractWriteQueryProps & {
  contributeFunds: (contractAddress?: Address) => void;
};

type UseContributeFundsParams = {
  amount: bigint;
  beneficiary: Address;
  contractAddress?: Address;
  vestingContractAddress?: Address;
};

export function useVestingContributeFunds({
  amount,
  beneficiary,
  contractAddress,
  vestingContractAddress,
}: UseContributeFundsParams): UseContributeFunds {
  const [contractAddressOverride, setContractAddressOverride] = useState<Address | null>(null);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'TokenVestingStaking',
    functionName: 'contributeFunds',
    // biome-ignore lint/style/noNonNullAssertion: guaranteed to be defined at execution time
    args: [(contractAddressOverride ?? contractAddress)!, amount, beneficiary],
    addressOverride: vestingContractAddress,
  });

  const contributeFunds = (address?: Address) => {
    if (address) {
      setContractAddressOverride(address);
    } else if (!contractAddress) {
      throw new Error('Contract address is not defined');
    }
    return simulateAndWriteContract();
  };

  return {
    contributeFunds,
    ...rest,
  };
}

export type UseWithdrawContribution = ContractWriteQueryProps & {
  withdrawContribution: (contractAddress?: Address) => void;
};

export type UseWithdrawContributionParams = {
  contractAddress?: Address;
  vestingContractAddress?: Address;
};

export function useVestingWithdrawContribution({
  contractAddress,
  vestingContractAddress,
}: UseWithdrawContributionParams): UseWithdrawContribution {
  const [contractAddressOverride, setContractAddressOverride] = useState<Address | null>(null);

  const { simulateAndWriteContract, ...rest } = useContractWriteQuery({
    contract: 'TokenVestingStaking',
    functionName: 'withdrawContribution',
    // biome-ignore lint/style/noNonNullAssertion: guaranteed to be defined at execution time
    args: [(contractAddressOverride ?? contractAddress)!],
    addressOverride: vestingContractAddress,
  });

  const withdrawContribution = (address?: Address) => {
    if (address) {
      setContractAddressOverride(address);
    } else if (!contractAddress) {
      throw new Error('Contract address is not defined');
    }
    return simulateAndWriteContract();
  };

  return {
    withdrawContribution,
    ...rest,
  };
}
