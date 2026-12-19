import { useSubmitSolo } from '@/app/register/[nodeId]/solo/useSubmitSolo';
import { useGatedToken } from '@/components/StakingTokenGate';
import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import type { UseRegisterNodeParams } from '@/hooks/useRegisterNode';
import useRegisterNodeVesting from '@/hooks/useRegisterNodeVesting';
import { SESSION_NODE } from '@/lib/constants';
import { CONFIRMATION_TYPE, useNodesWithConfirmations } from '@/lib/volatile-storage';
import { useActiveVestingContractAddress } from '@/providers/vesting-provider';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import Typography from '@session/ui/components/Typography';
import { cn } from '@session/ui/lib/utils';
import { PROGRESS_STATUS, Progress } from '@session/ui/motion/progress';
import type { Ed25519PublicKey } from '@session/util-crypto/keys';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo } from 'react';
import { isAddress } from 'viem';

export function SubmitSoloVesting({ params }: { params: UseRegisterNodeParams }) {
  const dict = useTranslations('actionModules.registration.submitSolo');
  const dictShared = useTranslations('actionModules.shared');
  // A vesting contract stakes SESH: the gated token is SESH here.
  const stakingToken = useGatedToken();

  const vestingContractAddress = useActiveVestingContractAddress();

  const vestingParams = useMemo(() => {
    const rewardsAddress = params.contributors[0].staker.beneficiary;

    if (!rewardsAddress || !isAddress(rewardsAddress)) {
      throw new Error(
        `Rewards address is not a valid Ethereum address or is not set: ${rewardsAddress}`
      );
    }

    if (!vestingContractAddress || !isAddress(vestingContractAddress)) {
      throw new Error(
        `Vesting contract address is not a valid Ethereum address or is not set: ${vestingContractAddress}`
      );
    }

    return {
      blsPubKey: params.blsPubKey,
      blsSignature: params.blsSignature,
      nodePubKey: params.nodePubKey,
      userSignature: params.userSignature,
      bls381: params.bls381,
      rewardsAddress,
      vestingContractAddress: vestingContractAddress,
      stakeAmount: stakingToken.requirement,
    };
  }, [params, vestingContractAddress, stakingToken.requirement]);

  const {
    registerAndStake,
    resetRegisterAndStake,
    enabled,
    addBLSStatus,
    addBLSErrorMessage,
    addBLSSimulateError,
    addBLSWriteError,
    addBLSTransactionError,
  } = useRegisterNodeVesting(vestingParams);

  const isError = addBLSStatus === PROGRESS_STATUS.ERROR;

  const { addConfirmingNode } = useNodesWithConfirmations();
  const { confirmations, remainingTimeEst, handleRetry, setConfirmTimestampMs } = useSubmitSolo({
    error: addBLSTransactionError ?? addBLSWriteError ?? addBLSSimulateError,
    enabled,
    isError,
    registerAndStake,
    resetRegisterAndStake,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: We don't want to re-trigger on function updates
  useEffect(() => {
    if (addBLSStatus === PROGRESS_STATUS.SUCCESS && vestingContractAddress) {
      const staker = params.contributors[0].staker;
      const confirmedTimestamp = Date.now() + SESSION_NODE.NETWORK_CONFIRMATION_TIME_AVG_MS;
      addConfirmingNode({
        pubkeyEd25519: params.nodePubKey as Ed25519PublicKey,
        pubkeyBls: params.blsPubKey,
        rewardsAddress: staker.beneficiary,
        operatorAddress: vestingContractAddress,
        confirmationType: CONFIRMATION_TYPE.REGISTRATION,
        estimatedConfirmationTimestampMs: confirmedTimestamp,
        confirmationOwner: vestingContractAddress,
        stakingToken: stakingToken.address,
        stakeAmount: stakingToken.requirement.toString(),
      });
      setConfirmTimestampMs(confirmedTimestamp);
    }
  }, [addBLSStatus, params, vestingContractAddress]);

  return (
    <div>
      <Typography variant="h3" className="text-start">
        {dictShared('progress')}
      </Typography>
      <Progress
        steps={[
          {
            text: {
              [PROGRESS_STATUS.IDLE]: dict('arbitrum.idle'),
              [PROGRESS_STATUS.PENDING]: dict('arbitrum.pending'),
              [PROGRESS_STATUS.SUCCESS]: dict('arbitrum.success'),
              [PROGRESS_STATUS.ERROR]: addBLSErrorMessage,
            },
            status: addBLSStatus,
          },
          {
            text: {
              [PROGRESS_STATUS.IDLE]: dict('network.idle'),
              [PROGRESS_STATUS.PENDING]: dict('network.pending', {
                progress: `${confirmations}/5`,
                remainingTime: remainingTimeEst,
              }),
              [PROGRESS_STATUS.SUCCESS]: dict('network.success'),
              [PROGRESS_STATUS.ERROR]: addBLSErrorMessage,
            },
            status:
              addBLSStatus === PROGRESS_STATUS.SUCCESS
                ? PROGRESS_STATUS.PENDING
                : PROGRESS_STATUS.IDLE,
          },
        ]}
      />
      <WalletInteractionButtonWithLocales
        className={cn('w-full', !isError && 'hidden')}
        disabled={!isError}
        variant="outline"
        onClick={handleRetry}
        data-testid={ButtonDataTestId.Register_Submit_Solo_Retry}
      >
        {dictShared('retry')}
      </WalletInteractionButtonWithLocales>
    </div>
  );
}
