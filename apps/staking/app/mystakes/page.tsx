import BottomModule from '@/app/mystakes/modules/BottomModule';
import DailyRewardModule from '@/app/mystakes/modules/DailyRewardModule';
import StakedNodesModule from '@/app/mystakes/modules/StakedNodesModule';
import UnclaimedRewardsModule from '@/app/mystakes/modules/UnclaimedRewardsModule';
import UnclaimedStakesModule from '@/app/mystakes/modules/UnclaimedStakesModule';
import UnlockingStakesModule from '@/app/mystakes/modules/UnlockingStakesModule';
import { ErrorBox } from '@/components/Error/ErrorBox';
import { StakingTokensErrorBanner } from '@/components/StakingTokenGate';
import { siteMetadata } from '@/lib/metadata';
import { ModuleGrid } from '@session/ui/components/ModuleGrid';
import { getTranslations } from 'next-intl/server';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import ClaimTokensModule from './modules/ClaimTokensModule';
import StakedBalanceModule from './modules/StakedBalanceModule';
import TotalRewardsModule from './modules/TotalRewardsModule';

export async function generateMetadata() {
  const dict = await getTranslations('metadata.myStakes');
  return siteMetadata({
    title: dict('title'),
    description: dict('description'),
  });
}

export default function Page() {
  return (
    <ModuleGrid size="lg" className="h-full px-4 md:px-10 lg:auto-rows-auto">
      <div className="col-span-1 flex h-full flex-col gap-1 pb-8 lg:max-h-screen-without-header lg:gap-2 lg:overflow-y-auto lg:overflow-x-hidden">
        <ModuleGrid className="mr-1">
          <StakedBalanceModule />
          <DailyRewardModule />
          <TotalRewardsModule />
          <UnlockingStakesModule />
          <UnclaimedRewardsModule />
          <UnclaimedStakesModule />
          <ClaimTokensModule />
        </ModuleGrid>
        <BottomModule />
      </div>
      <div className="col-span-2 mt-6 h-full pb-8 lg:mt-0 lg:max-h-screen-without-header">
        <ModuleGrid variant="section" colSpan={2} className="h-full">
          <ErrorBoundary errorComponent={ErrorBox}>
            <StakingTokensErrorBanner className="mx-4 mb-2" />
            <StakedNodesModule />
          </ErrorBoundary>
        </ModuleGrid>
      </div>
    </ModuleGrid>
  );
}
