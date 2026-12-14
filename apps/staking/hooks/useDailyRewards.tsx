import type { TokenAmount } from '@/components/TokenAmounts';
import { BACKEND, PREFERENCE, STAKING_CHAIN } from '@/lib/constants';
import { dailyRewardOver24h, dailyRewardsByToken } from '@/lib/daily-rewards';
import { getDailyRewards } from '@/lib/queries/getDailyRewards';
import { useStakingBackendQueryWithParams } from '@/lib/staking-api-client';
import { addresses } from '@session/contracts';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { skipToken } from '@tanstack/react-query';
import { useMemo } from 'react';
import { usePreferences } from 'usepref';
import type { Address } from 'viem';

export const useDailyRewards = (params?: { addressOverride?: Address }) => {
  const { address: connectedAddress } = useWallet();
  const { getItem } = usePreferences();
  const address = params?.addressOverride ?? connectedAddress;

  const autoRefresh = !getItem<boolean>(PREFERENCE.DISABLE_BACKEND_AUTO_REFRESH);

  const enabled = !!address;

  const { data, status, refetch } = useStakingBackendQueryWithParams(
    getDailyRewards,
    address ? { address } : skipToken,
    {
      enabled,
      refetchInterval: autoRefresh ? BACKEND.NODE_TARGET_UPDATE_INTERVAL_SECONDS * 1000 : undefined,
    }
  );

  const seshAddress = addresses.Token[STAKING_CHAIN.id];

  const parsedData = useMemo(() => {
    const now = Math.trunc(Date.now() / 1000);
    const sesh = dailyRewardOver24h(data?.rewards ?? [], now);
    const byToken: Array<TokenAmount> = data ? dailyRewardsByToken(data, seshAddress, now) : [];

    return {
      dailyRewardAmount: sesh.amount,
      dailyRewardFrom: sesh.from,
      dailyRewardTo: sesh.to,
      dataInRange: sesh.inRange,
      /** Every token's 24-hour rewards, SESH first; the fields above are SESH's */
      dailyRewardsByToken: byToken,
    };
  }, [data, seshAddress]);

  return {
    ...parsedData,
    refetch,
    status,
    enabled,
  };
};
