import type { StakingToken } from '@session/contracts/hooks/StakingTokens';
import { useTranslations } from 'next-intl';

/**
 * Why a node has no token to stake: the network does not take the new token yet (`awaitedNewToken`),
 * or a vesting contract, which holds SESH alone, has a node that may not stake it.
 */
export function NoStakingLane({
  awaitedNewToken,
  switching,
}: {
  awaitedNewToken?: StakingToken;
  switching?: boolean;
}) {
  const dict = useTranslations('actionModules.registration.start.chooseToken');
  return (
    <span className="text-sm text-warning">
      {awaitedNewToken
        ? dict.rich(switching ? 'noLaneWhileSwitching' : 'noLaneBeforeFork', {
            symbol: awaitedNewToken.symbol,
            b: (chunks) => <b>{chunks}</b>,
          })
        : dict.rich('noLane', { symbol: 'SESH', b: (chunks) => <b>{chunks}</b> })}
    </span>
  );
}
