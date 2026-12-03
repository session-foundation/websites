import { useSubmitSolo } from '@/app/register/[nodeId]/solo/useSubmitSolo';
import { useGatedToken } from '@/components/StakingTokenGate';
import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import useRegisterNode, { type UseRegisterNodeParams } from '@/hooks/useRegisterNode';
import { SESSION_NODE } from '@/lib/constants';
import { CONFIRMATION_TYPE, useNodesWithConfirmations } from '@/lib/volatile-storage';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import { formatTokenBigInt } from '@session/contracts/hooks/StakingTokens';
import Typography from '@session/ui/components/Typography';
import { cn } from '@session/ui/lib/utils';
import { PROGRESS_STATUS, Progress } from '@session/ui/motion/progress';
import type { Ed25519PublicKey } from '@session/util-crypto/keys';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

export function SubmitSoloWallet({ params }: { params: UseRegisterNodeParams }) {
  const dict = useTranslations('actionModules.registration.submitSolo');
  const dictShared = useTranslations('actionModules.shared');
  const stakingToken = useGatedToken();
  const tokenValues = {
    tokenSymbol: stakingToken.symbol,
    fullStateAmount: formatTokenBigInt(stakingToken.requirement, stakingToken, 0),
  };

  const {
    registerAndStake,
    resetRegisterAndStake,
    enabled,
    allowanceReadStatus,
    approveWriteStatus,
    addBLSStatus,
    approveErrorMessage,
    addBLSErrorMessage,
    approveWriteError,
    approveSimulateError,
    approveTransactionError,
    addBLSSimulateError,
    addBLSWriteError,
    addBLSTransactionError,
  } = useRegisterNode(params);

  const isError =
    allowanceReadStatus === PROGRESS_STATUS.ERROR ||
    approveWriteStatus === PROGRESS_STATUS.ERROR ||
    addBLSStatus === PROGRESS_STATUS.ERROR;

  const { addConfirmingNode } = useNodesWithConfirmations();

  const { confirmations, remainingTimeEst, handleRetry, setConfirmTimestampMs } = useSubmitSolo({
    error:
      addBLSTransactionError ??
      addBLSWriteError ??
      addBLSSimulateError ??
      approveTransactionError ??
      approveWriteError ??
      approveSimulateError,
    enabled,
    isError,
    registerAndStake,
    resetRegisterAndStake,
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: We don't want to re-trigger on function updates
  useEffect(() => {
    if (addBLSStatus === PROGRESS_STATUS.SUCCESS) {
      const staker = params.contributors[0].staker;
      const confirmedTimestamp = Date.now() + SESSION_NODE.NETWORK_CONFIRMATION_TIME_AVG_MS;
      addConfirmingNode({
        pubkeyEd25519: params.nodePubKey as Ed25519PublicKey,
        pubkeyBls: params.blsPubKey,
        rewardsAddress: staker.beneficiary,
        operatorAddress: staker.addr,
        confirmationType: CONFIRMATION_TYPE.REGISTRATION,
        estimatedConfirmationTimestampMs: confirmedTimestamp,
        confirmationOwner: staker.addr,
        stakingToken: params.tokenAddress,
        stakeAmount: params.contributors[0].stakedAmount.toString(),
      });
      setConfirmTimestampMs(confirmedTimestamp);
    }
  }, [addBLSStatus, params]);

  return (
    <div>
      <Typography variant="h3" className="text-start">
        {dictShared('progress')}
      </Typography>
      <Progress
        steps={[
          {
            text: {
              [PROGRESS_STATUS.IDLE]: dict('approve.idle', tokenValues),
              [PROGRESS_STATUS.PENDING]: dict('approve.pending', tokenValues),
              [PROGRESS_STATUS.SUCCESS]: dict('approve.success', tokenValues),
              [PROGRESS_STATUS.ERROR]: approveErrorMessage,
            },
            status: Math.min(allowanceReadStatus, approveWriteStatus),
          },
          {
            text: {
              [PROGRESS_STATUS.IDLE]: dict('arbitrum.idle', tokenValues),
              [PROGRESS_STATUS.PENDING]: dict('arbitrum.pending', tokenValues),
              [PROGRESS_STATUS.SUCCESS]: dict('arbitrum.success', tokenValues),
              [PROGRESS_STATUS.ERROR]: addBLSErrorMessage,
            },
            status: Math.min(
              addBLSStatus,
              Math.max(allowanceReadStatus, PROGRESS_STATUS.IDLE),
              Math.max(approveWriteStatus, PROGRESS_STATUS.IDLE)
            ),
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
