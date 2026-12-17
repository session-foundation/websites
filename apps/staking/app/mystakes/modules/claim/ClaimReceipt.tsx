'use client';

import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import { DYNAMIC_MODULE } from '@/lib/constants';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import { ServiceNodeRewardsAbi } from '@session/contracts/abis';
import { useTokenInfo, useTokenInfos } from '@session/contracts/hooks/StakingTokens';
import { CheckIcon } from '@session/ui/icons/CheckIcon';
import { LinkOutIcon } from '@session/ui/icons/LinkOutIcon';
import { PROGRESS_STATUS } from '@session/ui/motion/progress';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { Fragment, useEffect, useState } from 'react';
import { type Address, type Hash, type TransactionReceipt, parseEventLogs } from 'viem';

export type ClaimReceiptData = {
  hash: Hash;
  /** Every token the claim paid, from its RewardsClaimed events; empty before the hard fork's contract. */
  paid: Array<{ token: Address; amount: bigint }>;
  /** What the claim was for, shown when the events name no token. */
  fallbackText: string;
};

function claimReceiptData(receipt: TransactionReceipt, fallbackText: string): ClaimReceiptData {
  const paid = parseEventLogs({
    abi: ServiceNodeRewardsAbi,
    eventName: 'RewardsClaimed',
    logs: receipt.logs,
  })
    .filter(({ args }) => args.amount > 0n)
    .map(({ args }) => ({ token: args.token, amount: args.amount }));
  return { hash: receipt.transactionHash, paid, fallbackText };
}

/**
 * The receipts of the claims made since the dialog opened, newest first, each once it is through.
 * `onUnlock` readies the next claim once the token rows say with `onRowsRead` that they were read again
 * after it. Before the upgrade there are no rows, and a claim stays done: nothing is left to claim until
 * the network signs a new amount.
 */
export function useClaimReceipt(
  status: PROGRESS_STATUS,
  transaction: TransactionReceipt | undefined,
  fallbackText: string,
  onUnlock: () => void
) {
  const [receipts, setReceipts] = useState<Array<ClaimReceiptData>>([]);
  const latest = receipts[0];

  // biome-ignore lint/correctness/useExhaustiveDependencies: once per claim through
  useEffect(() => {
    if (status !== PROGRESS_STATUS.SUCCESS || !transaction) return;
    if (latest?.hash === transaction.transactionHash) return;
    setReceipts((earlier) => [claimReceiptData(transaction, fallbackText), ...earlier]);
  }, [status, transaction]);

  const onRowsRead = (claim: Hash) => {
    if (claim === latest?.hash && status === PROGRESS_STATUS.SUCCESS) onUnlock();
  };

  return { receipts, latest, onRowsRead };
}

/**
 * What a claim paid, as text: each token's amount and symbol, or its fallback text when the events name
 * no token. Undefined until every token's details are read.
 */
export function usePaidText(receipt?: ClaimReceiptData) {
  const infos = useTokenInfos(receipt?.paid.map(({ token }) => token) ?? []);
  if (!receipt) return undefined;
  if (!receipt.paid.length) return receipt.fallbackText;
  if (infos.some((info) => !info)) return undefined;
  return receipt.paid
    .map(({ amount }, i) => {
      const info = infos[i];
      return info
        ? `${formatBigIntTokenValue(amount, info.decimals, DYNAMIC_MODULE.ROUNDED_DECIMALS)} ${info.symbol}`
        : '';
    })
    .join(', ');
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

/** What each claim made since the dialog opened paid, newest first, each with its transaction. */
export function ClaimReceipts({
  receipts,
  dictionary,
}: {
  receipts: Array<ClaimReceiptData>;
  dictionary: ClaimDict;
}) {
  if (!receipts.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {receipts.map((receipt) => (
        <ClaimReceipt key={receipt.hash} receipt={receipt} dictionary={dictionary} />
      ))}
    </div>
  );
}

function ClaimReceipt({
  receipt,
  dictionary,
}: { receipt: ClaimReceiptData; dictionary: ClaimDict }) {
  const amounts = receipt.paid.length
    ? receipt.paid.map(({ token, amount }, i) => (
        <Fragment key={token}>
          {i > 0 ? ', ' : null}
          <PaidAmount token={token} amount={amount} />
        </Fragment>
      ))
    : receipt.fallbackText;
  return (
    <output
      data-testid={SpecialDataTestId.Claim_Receipt}
      className="flex items-start gap-1.5 px-3.5 text-start text-sm"
    >
      <CheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-session-green" aria-hidden />
      <span>
        {dictionary.rich('dialog.receipt.claimed', { amounts: () => amounts })}
        {' · '}
        <a
          href={`/explorer/arbitrum/tx/${receipt.hash}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 whitespace-nowrap text-session-green underline-offset-2 hover:underline"
        >
          {dictionary('dialog.receipt.transaction')}
          <LinkOutIcon className="h-3.5 w-3.5" />
        </a>
      </span>
    </output>
  );
}
