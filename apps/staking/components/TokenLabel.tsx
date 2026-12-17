'use client';

import { useStakingTokens, useTokenInfo } from '@session/contracts/hooks/StakingTokens';
import { cn } from '@session/ui/lib/utils';
import type { Address } from 'viem';

/** Each kind of token's label colours: SESH in Session green, the new token in its own brand colours. */
const TOKEN_LABEL_COLOURS = {
  sesh: 'border border-session-green/40 bg-[#0d2a1e] text-session-green',
  newToken: 'bg-[#d9fce8] text-[#3a5e3c]',
  other: 'bg-[#2775ca] text-white',
} as const;

const sameAddress = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/** A token's symbol as a coloured label. */
export function TokenLabel({ token, className }: { token: Address; className?: string }) {
  const { sesh, newToken } = useStakingTokens();
  const info = useTokenInfo(token);
  const kind = sameAddress(token, sesh?.address)
    ? 'sesh'
    : sameAddress(token, newToken?.address)
      ? 'newToken'
      : 'other';
  return (
    <span
      className={cn(
        'inline-block rounded-md px-1.5 align-middle font-semibold leading-snug tracking-wide',
        TOKEN_LABEL_COLOURS[kind],
        className
      )}
      style={{ fontSize: 'max(11px, 0.42em)' }}
    >
      {info?.symbol ?? '…'}
    </span>
  );
}
