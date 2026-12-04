'use client';

import DynamicModuleCard from '@/app/mystakes/modules/DynamicModuleCard';
import type { AddressModuleProps } from '@/app/mystakes/modules/types';
import { TokenAmountList, amountsOf } from '@/components/TokenAmounts';
import { useNetworkBalances } from '@/hooks/useNetworkBalances';
import { DYNAMIC_MODULE, URL } from '@/lib/constants';
import { externalLink } from '@/lib/locale-defaults';
import type { QUERY_STATUS } from '@/lib/query';
import { useTranslations } from 'next-intl';

export default function UnclaimedRewardsModule({
  addressOverride,
  titleOverride,
  size,
  variant,
}: AddressModuleProps) {
  const dict = useTranslations('modules.unclaimedRewards');

  const { byToken, status, refetch, enabled } = useNetworkBalances({
    addressOverride,
  });

  return (
    <DynamicModuleCard
      titleLong={titleOverride ?? dict('title')}
      tooltipContent={dict.rich('description', {
        link: externalLink(URL.LEARN_MORE_UNCLAIMED_REWARDS),
      })}
      status={status as QUERY_STATUS}
      refetch={refetch}
      enabled={enabled}
      size={size}
      variant={variant}
    >
      <TokenAmountList
        amounts={amountsOf(byToken, 'claimableRewards')}
        decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS}
      />
    </DynamicModuleCard>
  );
}
