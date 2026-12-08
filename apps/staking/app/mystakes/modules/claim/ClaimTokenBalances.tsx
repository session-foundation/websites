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
import { ClockIcon } from '@session/ui/icons/ClockIcon';
import { WalletIcon } from '@session/ui/icons/WalletIcon';
import { useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

/**
 * One token of the claim: `amount` is what the claim pays now, `note` why the rest is held back and when it
 * can be claimed. Both read the same cached queries, so the dialog lists the amounts first and the notes
 * after them.
 */
function ClaimTokenBalance({
  address,
  token,
  signedAmount,
  claimed: claimDone,
  part,
  dictionary,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  claimed: boolean;
  part: 'amount' | 'note';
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
    if (part === 'amount' || !isRefreshed) return null;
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

  if (part === 'amount')
    return (
      <TokenAmountText
        token={token}
        amount={payout ?? owed}
        decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS}
      />
    );
  return payout !== undefined && payout < owed ? (
    <ClaimRestNote
      message="heldBack"
      token={token}
      amount={owed - payout}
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
  ) : null;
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
  message: 'heldBack' | 'leftToClaim';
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
  const Icon = cap === 'funds' ? WalletIcon : ClockIcon;
  return (
    <span className="flex items-start gap-2 rounded-lg bg-session-white/5 px-3 py-2 text-start text-sm">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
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
    </span>
  );
}

/** What the claim pays now in each token the network signed. */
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
          part="amount"
          dictionary={dictionary}
        />
      ))}
    </span>
  );
}

/** Why part of a token is held back and when it can be claimed, one note per token: none when all is paid. */
export function ClaimTokenNotes({
  address,
  balances,
  claimed,
  dictionary,
}: {
  address: Address;
  balances?: Array<{ token: Address; amount: bigint }>;
  claimed: boolean;
  dictionary: ClaimDict;
}) {
  if (!balances) return null;
  return (
    <span className="flex flex-col gap-2 empty:hidden">
      {balances.map(({ token, amount }) => (
        <ClaimTokenBalance
          key={token}
          address={address}
          token={token}
          signedAmount={amount}
          claimed={claimed}
          part="note"
          dictionary={dictionary}
        />
      ))}
    </span>
  );
}
