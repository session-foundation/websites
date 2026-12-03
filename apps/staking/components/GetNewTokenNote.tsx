'use client';

import { NEXT_PUBLIC_NEW_TOKEN_SWAP_URL } from '@/lib/env';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import { useTranslations } from 'next-intl';

/** Where to get the new token: an optional outside swap, which the Foundation does not run. */
export function GetNewTokenNote({ symbol }: { symbol: string }) {
  const dict = useTranslations('actionModules.getNewToken');
  return (
    <span
      className="text-session-text-secondary text-sm"
      data-testid={SpecialDataTestId.Get_New_Token_Note}
    >
      {NEXT_PUBLIC_NEW_TOKEN_SWAP_URL
        ? dict.rich('withLink', {
            symbol,
            link: (chunks) => (
              <a
                href={NEXT_PUBLIC_NEW_TOKEN_SWAP_URL}
                target="_blank"
                rel="noreferrer"
                className="text-session-green underline"
              >
                {chunks}
              </a>
            ),
          })
        : dict('withoutLink', { symbol })}
    </span>
  );
}
