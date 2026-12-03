'use client';

import {
  type StakingToken,
  formatTokenBigInt,
  useStakingTokens,
} from '@session/contracts/hooks/StakingTokens';
import { LoadingText } from '@session/ui/components/loading-text';
import { cn } from '@session/ui/lib/utils';
import { useTranslations } from 'next-intl';
import { type ReactNode, createContext, useContext } from 'react';

const StakingTokenContext = createContext<StakingToken | null>(null);

/**
 * Renders `children` only once `token` is known, and gives them that token through
 * {@link useGatedToken}. An amount can't be scaled or labelled before its token is known, and
 * assuming SESH shows a new-token amount a billion times too large. When the token can't be read
 * (`isError`) it says so in place of `fallback`.
 */
export function StakingTokenGate({
  token,
  isError,
  fallback = <LoadingText />,
  children,
}: {
  token: StakingToken | undefined;
  isError?: boolean;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  if (!token) return isError ? <StakingTokenError /> : fallback;
  return <StakingTokenContext.Provider value={token}>{children}</StakingTokenContext.Provider>;
}

export function StakingTokenError() {
  const dictionary = useTranslations('general');
  return (
    <span className="text-sm text-warning" role="alert">
      {dictionary('stakingTokenError')}
    </span>
  );
}

/**
 * Says once, above a list of cards, that the staking tokens can't be read: the cards' amounts stay on
 * their placeholder until they can.
 */
export function StakingTokensErrorBanner({ className }: { className?: string }) {
  const { isError } = useStakingTokens();
  if (!isError) return null;
  return (
    <div className={cn('rounded-lg border border-warning bg-warning/10 px-3 py-2', className)}>
      <StakingTokenError />
    </div>
  );
}

/** The token of the nearest {@link StakingTokenGate}. */
export function useGatedToken(): StakingToken {
  const token = useContext(StakingTokenContext);
  if (!token) throw new Error('useGatedToken is called outside a StakingTokenGate');
  return token;
}

/** An amount in `token`, or a loading placeholder while the token is not known. */
export function TokenAmount({
  value,
  token,
  decimals,
}: {
  value: bigint | null | undefined;
  token: Pick<StakingToken, 'symbol' | 'decimals'> | undefined;
  decimals?: number;
}) {
  return token ? formatTokenBigInt(value, token, decimals) : <LoadingText />;
}
