'use client';

import { TokenLabel } from '@/components/TokenLabel';
import type { TokenBalances } from '@/lib/network-balances';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import {
  formatTokenBigInt,
  useStakingTokens,
  useTokenInfo,
  useTokenInfos,
  useTokenInfosSettled,
} from '@session/contracts/hooks/StakingTokens';
import { LoadingText } from '@session/ui/components/loading-text';
import { cn } from '@session/ui/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@session/ui/ui/popover';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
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
 * Shrinks one line of `length` characters to the card's width when it is long. `cqi` is measured on the
 * card's content box, inside its padding; a digit or letter of the portal's font is about 0.56em wide.
 */
const fitToCard = (length: number, max: string) =>
  `min(${max}, ${(98 / (0.56 * length)).toFixed(1)}cqi)`;

// A card's single figure (text-3xl). The card shrinks its figure's font to fit everything in it as one
// line, so rows of a list start from this size rather than from the font they inherit.
const FIGURE_SIZE = '1.875rem';

/** At most this many tokens are listed in a card; the others are behind a "+N" button. */
const LISTED_TOKENS = 2;

/**
 * Amounts of several tokens, one per row, in plain text: the new token first, then SESH, then the others,
 * of which only the first {@link LISTED_TOKENS} are listed and the rest open from a "+N" button. Zero
 * amounts are left out, unless every amount is zero: then the first token given shows its zero. Two rows
 * take a slightly smaller size than a card's single figure. The "+N" pill is 32px tall; its touch area
 * reaches 44px. Until every token's symbol and decimals and the order are known, it shows the card's
 * loading dots: the rows appear together, in their final order.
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
  const dict = useTranslations('general');
  const { sesh, newToken, isLoading: isLoadingOrder, isError: isOrderError } = useStakingTokens();
  const ordered = useMemo(() => {
    const rank = ({ token }: TokenAmount) => {
      const address = token.toLowerCase();
      if (address === newToken?.address.toLowerCase()) return 0;
      if (address === sesh?.address.toLowerCase()) return 1;
      return 2;
    };
    // A stable sort: tokens of the same rank keep their order.
    return [...amounts].sort((a, b) => rank(a) - rank(b));
  }, [amounts, sesh, newToken]);
  const nonZero = ordered.filter(({ amount }) => amount > 0n);
  // All zero: the zero of the first token given, as the caller orders them (SESH for a SESH wallet).
  const all = nonZero.length ? nonZero : amounts.slice(0, 1);
  const { infos, settled } = useTokenInfosSettled(all.map(({ token }) => token));
  const texts = all.map(({ amount }, i) => {
    const info = infos[i];
    return info ? formatTokenBigInt(amount, info, decimals) : '…';
  });
  const shown = all.slice(0, LISTED_TOKENS);
  // Before the new token is known it ranks with the others, below SESH: its row would move up later.
  const onlySesh = all.every(({ token }) => token.toLowerCase() === sesh?.address.toLowerCase());
  const ready = settled && (onlySesh || !isLoadingOrder || isOrderError);
  if (!ready) return <LoadingText />;
  const more = all.length - shown.length;
  // Every row takes the size of the longest, so the rows read as one list.
  const fontSize = fitToCard(
    Math.max(...texts.slice(0, LISTED_TOKENS).map((text) => text.length)),
    shown.length > 1 ? FIGURE_SIZE : '1em'
  );
  return (
    <span className={cn('flex flex-col items-start gap-1', className)}>
      {shown.map(({ token }, i) => (
        <span
          key={token}
          data-token={token}
          className="whitespace-nowrap"
          style={shown.length > 1 ? { fontSize, lineHeight: 1.15 } : { fontSize }}
        >
          {texts[i]}
        </span>
      ))}
      {more > 0 ? (
        <Popover>
          <PopoverTrigger
            className="before:-inset-y-2 relative mt-1 inline-flex h-7 items-center justify-center rounded-full bg-[#123526] px-[11px] font-semibold text-[13px] text-session-green leading-none transition-colors before:absolute before:inset-x-0 hover:bg-[#184531] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-session-green"
            aria-label={dict('moreTokensAria', { count: more })}
            data-testid={SpecialDataTestId.Token_Amounts_More}
          >
            {dict('moreTokens', { count: more })}
          </PopoverTrigger>
          <PopoverContent align="start" className="flex w-auto min-w-44 flex-col gap-2 text-base">
            {all.slice(LISTED_TOKENS).map(({ token }, i) => (
              <span key={token} data-token={token} className="whitespace-nowrap">
                {texts[LISTED_TOKENS + i]}
              </span>
            ))}
          </PopoverContent>
        </Popover>
      ) : null}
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
