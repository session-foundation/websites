'use client';

import useRelativeTime from '@/hooks/useRelativeTime';
import { formatDate } from '@/lib/locale-client';
import { useUser } from '@/providers/user-provider';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import {
  GRANDFATHERED_STAKED,
  STAKING_LANE,
  isGrandfatheredAt,
  useGrandfathered,
  useStakingToken,
  useStakingTokens,
} from '@session/contracts/hooks/StakingTokens';
import type { Stake } from '@session/staking-api-js/schema';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

/**
 * On a SESH node that has left: how long it may still come back in SESH, for its operator and for the
 * rewards address the contract keeps the window for (the operator's beneficiary, which can be another
 * wallet). Only they can register it again; nothing for anyone else, once that window has passed, or
 * before the upgrade.
 */
export function SeshReturnDeadline({ stake }: { stake: Stake }) {
  const dictionary = useTranslations('nodeCard.staked.leftSesh');
  const { activeAddress } = useUser();
  const { token } = useStakingToken(stake.staking_token);
  const { newToken } = useStakingTokens();
  const isSeshAfterUpgrade = !!newToken && token?.lane === STAKING_LANE.SESH;
  const grandfathered = useGrandfathered(stake.service_node_pubkey, {
    enabled: isSeshAfterUpgrade,
  });
  // A node that is staked again has no window to show: its card from before can still be listed.
  const expiry = grandfathered.expiry === GRANDFATHERED_STAKED ? undefined : grandfathered.expiry;
  const deadline = useMemo(
    () => (expiry !== undefined ? new Date(Number(expiry) * 1000) : null),
    [expiry]
  );
  const remaining = useRelativeTime(deadline);

  if (
    !deadline ||
    !isSeshAfterUpgrade ||
    !isGrandfatheredAt(grandfathered, Math.trunc(Date.now() / 1000))
  ) {
    return null;
  }

  const values = {
    symbol: token.symbol,
    remaining: remaining ?? '',
    deadline: formatDate(deadline, { dateStyle: 'medium', timeStyle: 'short' }),
  };
  const active = activeAddress?.toLowerCase();
  const canRegister =
    !!active &&
    (stake.operator_address.toLowerCase() === active ||
      grandfathered.beneficiary?.toLowerCase() === active);
  if (!canRegister) return null;

  return (
    <span className="text-sm text-warning" data-testid={SpecialDataTestId.Sesh_Return_Deadline}>
      {dictionary('canReturn', values)}
    </span>
  );
}
