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
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

type ClaimRest = { amount: bigint; cap: 'limit' | 'funds' | null; claimCycle?: bigint };

/**
 * One token of the claim. `amount` shows what the claim pays now; `note` shows nothing and reports the part
 * held back, and why, to `onRest`, so the notes can group tokens by reason. Both read the same cached queries.
 */
function ClaimTokenBalance({
  address,
  token,
  signedAmount,
  claimed: claimDone,
  part,
  onRest,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  claimed: boolean;
  part: 'amount' | 'note';
  onRest?: (token: Address, rest: ClaimRest | null) => void;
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

  const owed = claimed !== undefined && signedAmount > claimed ? signedAmount - claimed : 0n;
  const payout =
    claimed === undefined || claimDone
      ? undefined
      : claimPayout({
          owed,
          limit: claimThreshold,
          claimedThisCycle: currentClaimTotal,
          freeFunds: free,
        });

  const rest = useMemo((): ClaimRest | null => {
    if (claimed === undefined) return null;
    if (claimDone) {
      if (!isRefreshed) return null;
      const left = rewards !== undefined && rewards > claimed ? rewards - claimed : 0n;
      if (left === 0n) return null;
      const cap = claimCap({
        owed: left,
        limit: claimThreshold,
        claimedThisCycle: currentClaimTotal,
        freeFunds: free,
      });
      return { amount: left, cap, claimCycle };
    }
    if (owed === 0n || payout === undefined || payout >= owed) return null;
    const cap =
      claimCap({
        owed,
        limit: claimThreshold,
        claimedThisCycle: currentClaimTotal,
        freeFunds: free,
      }) ?? 'limit';
    return { amount: owed - payout, cap, claimCycle };
  }, [
    claimed,
    claimDone,
    isRefreshed,
    rewards,
    owed,
    payout,
    claimThreshold,
    currentClaimTotal,
    free,
    claimCycle,
  ]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: report when the rest's values change
  useEffect(() => {
    if (part === 'note') onRest?.(token, rest);
  }, [part, token, rest?.amount, rest?.cap, rest?.claimCycle]);

  if (part === 'note' || claimed === undefined || claimDone || owed === 0n) return null;
  return (
    <TokenAmountText
      token={token}
      amount={payout ?? owed}
      decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS}
    />
  );
}

/**
 * Tokens held back for one reason, in one note: until the claim limit resets with the next claim cycle,
 * until the contract holds the funds, or, with no known reason, later.
 */
function ClaimRestNote({
  message,
  rests,
  cap,
  claimCycle,
  dictionary,
}: {
  message: 'heldBack' | 'leftToClaim';
  rests: Array<{ token: Address; amount: bigint }>;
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
  const amounts = () => (
    <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
      {rests.map(({ token, amount }) => (
        <TokenAmountText
          key={token}
          token={token}
          amount={amount}
          decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS}
        />
      ))}
    </span>
  );
  const Icon = cap === 'funds' ? WalletIcon : ClockIcon;
  return (
    <span className="flex items-start gap-2 rounded-lg bg-session-white/5 px-3 py-2 text-start text-sm">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span className="flex flex-col gap-1">
        {resetsAt
          ? dictionary.rich(`dialog.${message}Limit`, {
              amounts,
              time: time ?? '',
              relative: relative ?? '',
              hours: Number(claimCycle) / 3600,
            })
          : cap === 'funds'
            ? dictionary.rich(`dialog.${message}Funds`, { amounts })
            : dictionary.rich(`dialog.${message}`, { amounts })}
      </span>
    </span>
  );
}

/** What the claim pays now in each token the network signed. */
export function ClaimTokenBalances({
  address,
  balances,
  claimed,
}: {
  address: Address;
  balances: Array<{ token: Address; amount: bigint }>;
  claimed: boolean;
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
        />
      ))}
    </span>
  );
}

/** What the claim holds back, one note per reason with the tokens it holds: none when all is paid. */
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
  const [rests, setRests] = useState<Record<Address, ClaimRest | null>>({});
  const onRest = useCallback(
    (token: Address, rest: ClaimRest | null) => setRests((all) => ({ ...all, [token]: rest })),
    []
  );
  // Tokens grouped by why they are held back; a claim limit groups by its cycle, which sets the time.
  const groups = useMemo(() => {
    const byReason = new Map<
      string,
      {
        cap: ClaimRest['cap'];
        claimCycle?: bigint;
        rests: Array<{ token: Address; amount: bigint }>;
      }
    >();
    for (const { token } of balances ?? []) {
      const rest = rests[token];
      if (!rest) continue;
      const key = `${rest.cap}:${rest.cap === 'limit' ? rest.claimCycle : ''}`;
      const group = byReason.get(key) ?? { cap: rest.cap, claimCycle: rest.claimCycle, rests: [] };
      group.rests.push({ token, amount: rest.amount });
      byReason.set(key, group);
    }
    return [...byReason.entries()];
  }, [balances, rests]);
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
          onRest={onRest}
        />
      ))}
      {groups.map(([key, group]) => (
        <ClaimRestNote
          key={key}
          message={claimed ? 'leftToClaim' : 'heldBack'}
          rests={group.rests}
          cap={group.cap}
          claimCycle={group.claimCycle}
          dictionary={dictionary}
        />
      ))}
    </span>
  );
}
