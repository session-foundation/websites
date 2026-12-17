'use client';

import { NEXT_PUBLIC_HOME_TOKEN_SYMBOL } from '@/lib/env';
import { SENT_SYMBOL } from '@session/contracts';
import { useStakingTokens } from '@session/contracts/hooks/StakingTokens';
import { useTranslations } from 'next-intl';

/** The landing headline, naming the token a new node stakes. */
export function HomeTitle() {
  const dictionary = useTranslations('home');
  const { newToken, isLoading } = useStakingTokens();
  // `isLoading` also holds after a failed read, so the build's symbol stands in for both.
  const tokenSymbol = isLoading
    ? (NEXT_PUBLIC_HOME_TOKEN_SYMBOL ?? SENT_SYMBOL)
    : (newToken?.symbol ?? SENT_SYMBOL);
  return dictionary.rich('title', { tokenSymbol });
}
