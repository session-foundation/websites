'use client';
import DynamicModuleCard from '@/app/mystakes/modules/DynamicModuleCard';
import { WizardSectionDescription } from '@/components/Wizard';
import useDailyNodeReward from '@/hooks/useDailyNodeReward';
import { DYNAMIC_MODULE, URL } from '@/lib/constants';
import type { QUERY_STATUS } from '@/lib/query';
import { formatTokenBigInt } from '@session/contracts/hooks/StakingTokens';
import { formatSENTBigInt } from '@session/contracts/hooks/Token';
import type { ModuleProps } from '@session/ui/components/Module';
import { useTranslations } from 'next-intl';

export default function DailyNodeReward({ size, variant }: ModuleProps) {
  const { dailyNodeRewards, legacyDailyNodeReward, status, refetch } = useDailyNodeReward();
  // A token the block pays nothing in (SESH for 180 days from HF23) is left out.
  const paid = dailyNodeRewards?.filter(({ amount }) => amount > 0n) ?? [];
  const dict = useTranslations('modules.networkDailyRewards');

  return (
    <DynamicModuleCard
      titleLong={dict('title')}
      titleShort={dict('titleShort')}
      tooltipContent={
        <WizardSectionDescription
          className="text-base md:text-base"
          description={dict.rich('description', {
            linkOut: '',
          })}
          href={URL.LEARN_MORE_DAILY_REWARDS}
        />
      }
      status={status as QUERY_STATUS}
      refetch={refetch}
      enabled={true}
      size={size}
      variant={variant}
    >
      {dailyNodeRewards
        ? (paid.length ? paid : dailyNodeRewards.slice(0, 1))
            .map(({ amount, info }) =>
              formatTokenBigInt(amount, info, DYNAMIC_MODULE.ROUNDED_DECIMALS)
            )
            .join(' + ')
        : formatSENTBigInt(legacyDailyNodeReward ?? 0n, DYNAMIC_MODULE.ROUNDED_DECIMALS)}
    </DynamicModuleCard>
  );
}
