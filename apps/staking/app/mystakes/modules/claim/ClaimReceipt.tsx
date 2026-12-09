'use client';

import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import { DYNAMIC_MODULE } from '@/lib/constants';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import { ServiceNodeRewardsAbi } from '@session/contracts/abis';
import { useTokenInfo } from '@session/contracts/hooks/StakingTokens';
import { CheckIcon } from '@session/ui/icons/CheckIcon';
import { LinkOutIcon } from '@session/ui/icons/LinkOutIcon';
import { cn } from '@session/ui/lib/utils';
import { PROGRESS_STATUS } from '@session/ui/motion/progress';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { Fragment, useEffect, useState } from 'react';
import { type Address, type Hash, type TransactionReceipt, parseEventLogs } from 'viem';

/** How long the other claims wait after one, so what it paid is seen before the rows change. */
export const RECEIPT_LOCK_MS = 5_000;

export type ClaimReceiptData = {
  hash: Hash;
  /** Every token the claim paid, from its RewardsClaimed events; empty before the hard fork's contract. */
  paid: Array<{ token: Address; amount: bigint }>;
  /** What the claim was for, shown when the events name no token. */
  fallbackText: string;
  lockedUntil: number;
};

function claimReceiptData(receipt: TransactionReceipt, fallbackText: string): ClaimReceiptData {
  const paid = parseEventLogs({
    abi: ServiceNodeRewardsAbi,
    eventName: 'RewardsClaimed',
    logs: receipt.logs,
  })
    .filter(({ args }) => args.amount > 0n)
    .map(({ args }) => ({ token: args.token, amount: args.amount }));
  return {
    hash: receipt.transactionHash,
    paid,
    fallbackText,
    lockedUntil: Date.now() + RECEIPT_LOCK_MS,
  };
}

/**
 * The last claim's receipt, once it is through, and whether the other claims still wait on it. `onUnlock`
 * readies the next claim.
 */
export function useClaimReceipt(
  status: PROGRESS_STATUS,
  transaction: TransactionReceipt | undefined,
  fallbackText: string,
  onUnlock: () => void
) {
  const [receipt, setReceipt] = useState<ClaimReceiptData | null>(null);
  const [locked, setLocked] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: once per claim through
  useEffect(() => {
    if (status !== PROGRESS_STATUS.SUCCESS || !transaction) return;
    if (receipt?.hash === transaction.transactionHash) return;
    setReceipt(claimReceiptData(transaction, fallbackText));
    setLocked(true);
  }, [status, transaction]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: unlock once per receipt
  useEffect(() => {
    if (!locked || !receipt) return;
    const unlock = setTimeout(
      () => {
        setLocked(false);
        onUnlock();
      },
      Math.max(0, receipt.lockedUntil - Date.now())
    );
    return () => clearTimeout(unlock);
  }, [locked, receipt]);

  return { receipt, locked };
}

function PaidAmount({ token, amount }: { token: Address; amount: bigint }) {
  const info = useTokenInfo(token);
  if (!info) return null;
  return (
    <span className="whitespace-nowrap">
      {`${formatBigIntTokenValue(amount, info.decimals, DYNAMIC_MODULE.ROUNDED_DECIMALS)} ${info.symbol}`}
    </span>
  );
}

function useSecondsLeft(until: number) {
  const left = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const [seconds, setSeconds] = useState(left);
  // biome-ignore lint/correctness/useExhaustiveDependencies: left only reads until
  useEffect(() => {
    setSeconds(left());
    const id = setInterval(() => setSeconds(left()), 250);
    return () => clearInterval(id);
  }, [until]);
  return seconds;
}

/**
 * What the last claim paid, with its transaction. While the other claims wait it says for how long; after,
 * it stays as one line.
 */
export function ClaimReceipt({
  receipt,
  locked,
  dictionary,
}: {
  receipt: ClaimReceiptData | null;
  locked: boolean;
  dictionary: ClaimDict;
}) {
  const seconds = useSecondsLeft(receipt?.lockedUntil ?? 0);
  if (!receipt) return null;
  const amounts = receipt.paid.length
    ? receipt.paid.map(({ token, amount }, i) => (
        <Fragment key={token}>
          {i > 0 ? ', ' : null}
          <PaidAmount token={token} amount={amount} />
        </Fragment>
      ))
    : receipt.fallbackText;
  const link = (
    <a
      href={`/explorer/arbitrum/tx/${receipt.hash}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 whitespace-nowrap text-session-green underline-offset-2 hover:underline"
    >
      {dictionary('dialog.receipt.transaction')}
      <LinkOutIcon className="h-3.5 w-3.5 fill-session-green" />
    </a>
  );
  return (
    <output
      data-testid={SpecialDataTestId.Claim_Receipt}
      data-locked={locked}
      className={cn(
        'flex flex-col gap-1 rounded-xl text-start',
        locked ? 'border border-session-green bg-[#0f2a1f] px-3.5 py-3' : 'px-3.5 text-sm'
      )}
    >
      <span className={cn('flex items-start gap-1.5', locked && 'font-semibold')}>
        <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-session-green" aria-hidden />
        <span>
          {dictionary.rich('dialog.receipt.claimed', { amounts: () => amounts })}
          {locked ? null : <> · {link}</>}
        </span>
      </span>
      {locked ? (
        <span className="ps-[22px] text-session-text text-sm">
          {dictionary('dialog.receipt.opensIn', { seconds })} · {link}
        </span>
      ) : null}
    </output>
  );
}
