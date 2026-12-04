'use client';

import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import { TokenAmountText } from '@/components/TokenAmounts';
import useRelativeTime from '@/hooks/useRelativeTime';
import { DYNAMIC_MODULE } from '@/lib/constants';
import { useFormatDate } from '@/lib/locale-client';
import { claimCap, claimPayout, nextClaimCycleStart } from '@/lib/network-balances';
import {
  useClaimCycleDetails,
  useFreeRewardFunds,
  useRecipientBalances,
} from '@session/contracts/hooks/ServiceNodeRewards';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

function ClaimTokenBalance({
  address,
  token,
  signedAmount,
  claimed: claimDone,
  dictionary,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  claimed: boolean;
  dictionary: ClaimDict;
}) {
  const { claimed, rewards, refetch } = useRecipientBalances({ address, token });
  const {
    claimThreshold,
    currentClaimTotal,
    claimCycle,
    refetch: refetchLimit,
  } = useClaimCycleDetails({ token, enabled: true });
  const { free, refetch: refetchFree } = useFreeRewardFunds({ token, enabled: true });
  // The claim moved the balances, the cycle's total and the contract's funds: what is left, and why,
  // is only known from reads made after it.
  const [isRefreshed, setIsRefreshed] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch once the claim is through
  useEffect(() => {
    if (!claimDone) return;
    void Promise.allSettled([refetch(), refetchLimit(), refetchFree()]).then(() =>
      setIsRefreshed(true)
    );
  }, [claimDone]);

  if (claimed === undefined) return null;

  if (claimDone) {
    if (!isRefreshed) return null;
    const left = rewards !== undefined && rewards > claimed ? rewards - claimed : 0n;
    return left > 0n ? (
      <ClaimRestNote
        message="leftToClaim"
        token={token}
        amount={left}
        cap={claimCap({
          owed: left,
          limit: claimThreshold,
          claimedThisCycle: currentClaimTotal,
          freeFunds: free,
        })}
        claimCycle={claimCycle}
        dictionary={dictionary}
      />
    ) : null;
  }

  const owed = signedAmount > claimed ? signedAmount - claimed : 0n;
  if (owed === 0n) return null;
  const payout = claimPayout({
    owed,
    limit: claimThreshold,
    claimedThisCycle: currentClaimTotal,
    freeFunds: free,
  });

  return (
    <span className="flex flex-col items-end">
      <TokenAmountText token={token} amount={owed} decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS} />
      {payout !== undefined && payout < owed ? (
        <ClaimRestNote
          message="partialClaim"
          token={token}
          amount={payout}
          cap={
            claimCap({
              owed,
              limit: claimThreshold,
              claimedThisCycle: currentClaimTotal,
              freeFunds: free,
            }) ?? 'limit'
          }
          claimCycle={claimCycle}
          dictionary={dictionary}
        />
      ) : null}
    </span>
  );
}

/**
 * Why a token is not paid in full, and when the rest can be claimed: once its claim limit resets with
 * the next claim cycle, or once the contract holds the funds. With no known cap it gives the amount alone.
 */
function ClaimRestNote({
  message,
  token,
  amount,
  cap,
  claimCycle,
  dictionary,
}: {
  message: 'partialClaim' | 'leftToClaim';
  token: Address;
  amount: bigint;
  cap: 'limit' | 'funds' | null;
  claimCycle?: bigint;
  dictionary: ClaimDict;
}) {
  const resetsAt = useMemo(
    () =>
      cap === 'limit' && claimCycle
        ? new Date(nextClaimCycleStart(claimCycle, Math.trunc(Date.now() / 1000)))
        : null,
    [cap, claimCycle]
  );
  const relative = useRelativeTime(resetsAt, { addSuffix: true });
  const time = useFormatDate(resetsAt, { timeStyle: 'short' });
  const amountText = () => (
    <TokenAmountText token={token} amount={amount} decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS} />
  );
  return (
    <span className="text-sm text-warning">
      {resetsAt
        ? dictionary.rich(`dialog.${message}Limit`, {
            amount: amountText,
            time: time ?? '',
            relative: relative ?? '',
            hours: Number(claimCycle) / 3600,
          })
        : cap === 'funds'
          ? dictionary.rich(`dialog.${message}Funds`, { amount: amountText })
          : dictionary.rich(`dialog.${message}`, { amount: amountText })}
    </span>
  );
}

/** What the claim pays in each token the network signed, and, once it is through, what is left. */
export function ClaimTokenBalances({
  address,
  balances,
  claimed,
  dictionary,
}: {
  address: Address;
  balances: Array<{ token: Address; amount: bigint }>;
  claimed: boolean;
  dictionary: ClaimDict;
}) {
  return (
    <span className="flex flex-col items-end gap-1">
      {balances.map(({ token, amount }) => (
        <ClaimTokenBalance
          key={token}
          address={address}
          token={token}
          signedAmount={amount}
          claimed={claimed}
          dictionary={dictionary}
        />
      ))}
    </span>
  );
}
