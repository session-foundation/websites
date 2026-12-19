'use client';

import type { UseRegisterNodeParams } from '@/hooks/useRegisterNode';
import {
  formatAndHandleLocalizedContractErrorMessages,
  parseContractStatusToProgressStatus,
} from '@/lib/contracts';
import { useBls381Active } from '@session/contracts/hooks/ServiceNodeRewards';
import {
  useVestingAddBLSPubKey,
  useVestingContributeFunds,
  useVestingDeploySoloContract,
} from '@session/contracts/hooks/TokenVestingStaking';
import { PROGRESS_STATUS } from '@session/ui/motion/progress';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

// A vesting contract stakes the SESH it holds: it has no token to choose or approve.
export type UseRegisterNodeVestingParams = Omit<
  UseRegisterNodeParams,
  'contributors' | 'tokenAddress' | 'lane'
> & {
  rewardsAddress: Address;
  vestingContractAddress: Address;
  /** The SESH staking requirement, all of which the vesting contract stakes */
  stakeAmount: bigint;
};

/**
 * Registers a solo node staked by a vesting contract. Before the switch to BLS12-381 the vesting
 * contract calls `addBLSPublicKey` itself. After it, the wallet opens a SESH contribution contract
 * whose operator is the vesting contract, and the vesting contract fills it: two transactions, which
 * report as one step.
 */
export default function useRegisterNodeVesting({
  blsPubKey,
  blsSignature,
  nodePubKey,
  userSignature,
  bls381,
  rewardsAddress,
  vestingContractAddress,
  stakeAmount,
}: UseRegisterNodeVestingParams) {
  const [enabled, setEnabled] = useState<boolean>(false);
  const { bls381Active } = useBls381Active();

  const dict = useTranslations('actionModules.registration.submitSolo');
  const dictGeneral = useTranslations('general');

  const legacy = useVestingAddBLSPubKey({
    blsPubKey,
    blsSignature,
    nodePubKey,
    userSignature,
    rewardsAddress,
    vestingContractAddress,
  });

  const deploy = useVestingDeploySoloContract({ bls381, nodePubKey, vestingContractAddress });
  const contribute = useVestingContributeFunds({
    amount: stakeAmount,
    beneficiary: rewardsAddress,
    contractAddress: deploy.contractAddress,
    vestingContractAddress,
  });

  const registerAndStake = () => {
    setEnabled(true);
    if (!bls381Active) {
      legacy.addBLSPubKey();
    } else if (deploy.contractAddress) {
      // A retry after the contribution failed fills the contract already opened.
      contribute.contributeFunds();
    } else {
      deploy.deploySoloContract();
    }
  };

  const resetRegisterAndStake = () => {
    if (!bls381Active) {
      if (legacy.contractCallStatus !== 'idle') return;
      setEnabled(false);
      legacy.resetContract();
      return;
    }
    setEnabled(false);
    if (!deploy.contractAddress) deploy.resetContract();
    contribute.resetContract();
  };

  // The contribution follows the deployment as soon as the opened contract's address is known.
  // biome-ignore lint/correctness/useExhaustiveDependencies: Only trigger once the contract is opened
  useEffect(() => {
    if (
      enabled &&
      bls381Active &&
      deploy.contractAddress &&
      contribute.contractCallStatus === 'idle'
    ) {
      contribute.contributeFunds();
    }
  }, [enabled, bls381Active, deploy.contractAddress]);

  // The call that failed, or the one under way.
  const current = !bls381Active
    ? legacy
    : deploy.contractAddress || deploy.contractCallStatus === 'success'
      ? contribute
      : deploy;

  const addBLSErrorMessage = useMemo(
    () =>
      formatAndHandleLocalizedContractErrorMessages({
        errorGroupDictKey: 'arbitrum',
        dict,
        dictGeneral,
        simulateError: current.simulateError,
        writeError: current.writeError,
        transactionError: current.transactionError,
      }),
    [current.simulateError, current.writeError, current.transactionError, dict, dictGeneral]
  );

  const addBLSStatus = useMemo(() => {
    const status = parseContractStatusToProgressStatus(current.contractCallStatus);
    // The deployment alone registers nothing: the step stays pending until the contribution lands.
    if (current === deploy && status === PROGRESS_STATUS.SUCCESS) return PROGRESS_STATUS.PENDING;
    return status;
  }, [current, deploy]);

  return {
    registerAndStake,
    resetRegisterAndStake,
    addBLSErrorMessage,
    addBLSStatus,
    enabled,
    addBLSSimulateError: current.simulateError,
    addBLSWriteError: current.writeError,
    addBLSTransactionError: current.transactionError,
  };
}
