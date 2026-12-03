'use client';

import type { TokenBalances } from '@/lib/network-balances';
import {
  formatTokenBigInt,
  useTokenInfo,
  useTokenInfos,
} from '@session/contracts/hooks/StakingTokens';
import { cn } from '@session/ui/lib/utils';
import type { Address } from 'viem';

export type TokenAmount = { token: Address; amount: bigint };

/** An amount of any token, once its symbol and decimals are known. */
export function TokenAmountText({ token, amount, decimals }: TokenAmount & { decimals?: number }) {
  const info = useTokenInfo(token);
  return <span data-token={token}>{info ? formatTokenBigInt(amount, info, decimals) : '…'}</span>;
}

/**
 * Amounts of several tokens, one per line. Zero amounts are left out, unless every amount is zero:
 * then the first token shows its zero.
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
  return (
    <span className={cn('flex flex-col', className)}>
      {shown.map(({ token, amount }) => (
        <TokenAmountText key={token} token={token} amount={amount} decimals={decimals} />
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
