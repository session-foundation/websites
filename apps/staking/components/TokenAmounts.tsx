'use client';

import { TokenLabel } from '@/components/TokenLabel';
import type { TokenBalances } from '@/lib/network-balances';
import {
  formatTokenBigInt,
  useTokenInfo,
  useTokenInfos,
} from '@session/contracts/hooks/StakingTokens';
import { cn } from '@session/ui/lib/utils';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import type { Address } from 'viem';

export type TokenAmount = { token: Address; amount: bigint };

/** An amount of any token, with its symbol as a coloured label, once its decimals are known. */
export function TokenAmountText({ token, amount, decimals }: TokenAmount & { decimals?: number }) {
  const info = useTokenInfo(token);
  return (
    <span className="inline-flex items-baseline gap-1.5" data-token={token}>
      {info ? formatBigIntTokenValue(amount, info.decimals, decimals) : '…'}
      <TokenLabel token={token} />
    </span>
  );
}

/**
 * Shrinks one line of `length` characters to the card's width (`cqi`) when it is long: a glyph is about
 * 0.6em wide and the card's padding leaves about 85% of it.
 */
const fitToCard = (length: number) => `min(1em, ${(85 / (0.6 * length)).toFixed(1)}cqi)`;

/**
 * Amounts of several tokens, one per row, in plain text. Zero amounts are left out, unless every amount is zero:
 * then the first token shows its zero. Several rows take a smaller size than a card's single figure.
 */
export function TokenAmountList({
  amounts,
  decimals,
  className,
}: {
  amounts: Array<TokenAmount>;
  decimals?: number;
  className?: string;
}) {
  const nonZero = amounts.filter(({ amount }) => amount > 0n);
  const shown = nonZero.length ? nonZero : amounts.slice(0, 1);
  const infos = useTokenInfos(shown.map(({ token }) => token));
  const texts = shown.map(({ amount }, i) => {
    const info = infos[i];
    return info ? formatTokenBigInt(amount, info, decimals) : '…';
  });
  // Every row takes the size of the longest, so the rows read as one list.
  const fontSize = fitToCard(Math.max(...texts.map((text) => text.length)));
  return (
    <span
      className={cn('flex flex-col gap-0.5', className)}
      style={shown.length > 1 ? { fontSize: '0.72em' } : undefined}
    >
      {shown.map(({ token }, i) => (
        <span key={token} data-token={token} className="whitespace-nowrap" style={{ fontSize }}>
          {texts[i]}
        </span>
      ))}
    </span>
  );
}

/** Amounts of several tokens as one line, `12,530.62 SESH, 0.77 USDC`, leaving out zero amounts. */
export function useFormattedTokenAmounts(amounts: Array<TokenAmount>, decimals?: number) {
  const infos = useTokenInfos(amounts.map(({ token }) => token));
  return amounts
    .flatMap(({ amount }, i) => {
      const info = infos[i];
      return amount > 0n && info ? [formatTokenBigInt(amount, info, decimals)] : [];
    })
    .join(', ');
}

/** One balance field of each token, for {@link TokenAmountList}. */
export const amountsOf = (
  byToken: Array<TokenBalances>,
  field: Exclude<keyof TokenBalances, 'token'>
): Array<TokenAmount> =>
  byToken.map((balances) => ({ token: balances.token, amount: balances[field] }));
