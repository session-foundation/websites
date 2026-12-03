import { useTranslations } from 'next-intl';

/** Why a node has no token to stake: only a vesting contract, which holds SESH alone, can have none. */
export function NoStakingLane() {
  const dict = useTranslations('actionModules.registration.start.chooseToken');
  return <span className="text-sm text-warning">{dict('noLane', { symbol: 'SESH' })}</span>;
}
