import { useRegistrationWizard } from '@/app/register/[nodeId]/Registration';
import { NoStakingLane } from '@/app/register/[nodeId]/shared/NoStakingLane';
import {
  NODE_TYPE,
  REG_MODE,
  isUserSelectableRegistrationMode,
} from '@/app/register/[nodeId]/types';
import { ActionModuleTooltip } from '@/components/ActionModule';
import { StakingTokenError } from '@/components/StakingTokenGate';
import useRelativeTime from '@/hooks/useRelativeTime';
import { PREFERENCE, prefDetails } from '@/lib/constants';
import { REMOTE_FEATURE_FLAG } from '@/lib/feature-flags';
import { useRemoteFeatureFlagQuery } from '@/lib/feature-flags-client';
import { formatDate } from '@/lib/locale-client';
import { ButtonDataTestId, RadioDataTestId, SpecialDataTestId } from '@/testing/data-test-ids';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  STAKING_LANE,
  formatTokenBigInt,
  minimumOperatorStake,
} from '@session/contracts/hooks/StakingTokens';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  useForm,
} from '@session/ui/components/ui/form';
import { cn } from '@session/ui/lib/utils';
import { Button } from '@session/ui/ui/button';
import { RadioGroup, RadioGroupItem } from '@session/ui/ui/radio-group';
import { Tooltip } from '@session/ui/ui/tooltip';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { useMemo } from 'react';
import { z } from 'zod';

export const RegistrationStartFormSchema = z.object({
  mode: z.enum([REG_MODE.EXPRESS, REG_MODE.GUIDED], {
    required_error: 'You need to select a mode.',
  }),
  nodeType: z.enum([NODE_TYPE.SOLO, NODE_TYPE.MULTI], {
    required_error: 'You need to select a node type.',
  }),
});

export function StartTab() {
  const {
    dict,
    setStartData,
    mode,
    availableLanes,
    awaitedNewToken,
    newTokenSwitching,
    stakingToken,
    setLane,
    isLoadingStakingTokens,
    isStakingTokensError,
    grandfathered,
  } = useRegistrationWizard();
  const newToken = availableLanes.find(({ lane }) => lane === STAKING_LANE.NEW_TOKEN);
  const sesh = availableLanes.find(({ lane }) => lane === STAKING_LANE.SESH);
  const noLane = !isLoadingStakingTokens && availableLanes.length === 0;
  const stakeAmounts = stakingToken
    ? {
        minStakeSolo: formatTokenBigInt(stakingToken.requirement, stakingToken, 0),
        minStakeMulti: formatTokenBigInt(minimumOperatorStake(stakingToken), stakingToken, 0),
      }
    : undefined;

  const { enabled: soloDisabled } = useRemoteFeatureFlagQuery(
    REMOTE_FEATURE_FLAG.DISABLE_NODE_REGISTRATION_SOLO
  );
  const { enabled: multiDisabled } = useRemoteFeatureFlagQuery(
    REMOTE_FEATURE_FLAG.DISABLE_NODE_REGISTRATION_MULTI
  );

  const form = useForm<z.infer<typeof RegistrationStartFormSchema>>({
    resolver: zodResolver(RegistrationStartFormSchema),
    defaultValues: {
      mode: isUserSelectableRegistrationMode(mode)
        ? mode
        : prefDetails[PREFERENCE.PREF_REGISTRATION_MODE].defaultValue,
      nodeType: NODE_TYPE.SOLO,
    },
  });

  const soloButton = (
    <Button
      className={cn('uppercase', soloDisabled && 'w-full')}
      disabled={soloDisabled || isLoadingStakingTokens || noLane}
      data-testid={ButtonDataTestId.Registration_Start_Button_Solo}
      aria-label={dict('start.buttonSolo.aria', stakeAmounts)}
      onClick={() => {
        form.setValue('nodeType', NODE_TYPE.SOLO);
      }}
      type="submit"
    >
      {dict('start.buttonSolo.text')}
    </Button>
  );

  const multiButton = (
    <Button
      className={cn('uppercase', multiDisabled && 'w-full')}
      disabled={multiDisabled || isLoadingStakingTokens || noLane}
      data-testid={ButtonDataTestId.Registration_Start_Button_Multi}
      aria-label={dict('start.buttonMulti.aria', stakeAmounts)}
      onClick={() => {
        form.setValue('nodeType', NODE_TYPE.MULTI);
      }}
      type="submit"
    >
      {dict('start.buttonMulti.text')}
    </Button>
  );

  return (
    <Form {...form}>
      <form className="flex w-full flex-col gap-6" onSubmit={form.handleSubmit(setStartData)}>
        {isStakingTokensError ? <StakingTokenError /> : null}
        {grandfathered && sesh && newToken ? (
          <div className="flex flex-col items-start gap-3">
            <span className="font-semibold">{dict('start.chooseToken.title')}</span>
            <RadioGroup
              value={stakingToken?.lane}
              onValueChange={(lane) => setLane(lane as STAKING_LANE)}
              className="flex flex-col gap-3"
            >
              {[sesh, newToken].map((token) => (
                <div key={token.lane} className="flex items-center gap-2">
                  <RadioGroupItem
                    id={`registration-token-${token.lane}`}
                    value={token.lane}
                    data-testid={
                      token.lane === STAKING_LANE.SESH
                        ? RadioDataTestId.Registration_Start_Radio_Token_Sesh
                        : RadioDataTestId.Registration_Start_Radio_Token_New
                    }
                  />
                  <label
                    htmlFor={`registration-token-${token.lane}`}
                    className="cursor-pointer select-none"
                  >
                    {dict('start.chooseToken.option', {
                      symbol: token.symbol,
                      requirement: formatBigIntTokenValue(token.requirement, token.decimals, 0),
                    })}
                  </label>
                </div>
              ))}
            </RadioGroup>
            <GrandfatheringDeadline
              expiry={grandfathered.expiry}
              beneficiary={grandfathered.beneficiary}
              symbol={sesh.symbol}
              newSymbol={newToken.symbol}
            />
          </div>
        ) : newToken ? (
          <span className="text-session-text-secondary text-sm">
            {dict.rich('start.chooseToken.newTokenOnly', {
              symbol: newToken.symbol,
              b: (chunks) => <b>{chunks}</b>,
            })}
          </span>
        ) : noLane ? (
          <NoStakingLane awaitedNewToken={awaitedNewToken} switching={newTokenSwitching} />
        ) : null}
        <div className="flex flex-col gap-4">
          {!soloDisabled ? (
            soloButton
          ) : (
            <Tooltip tooltipContent={dict('start.registrationDisabledSolo')}>
              <div className="w-full">{soloButton}</div>
            </Tooltip>
          )}
          {!multiDisabled ? (
            multiButton
          ) : (
            <Tooltip tooltipContent={dict('start.registrationDisabledMulti')}>
              <div className="w-full">{multiButton}</div>
            </Tooltip>
          )}
        </div>
        <FormField
          control={form.control}
          name="mode"
          render={({ field }) => (
            <FormItem className="flex flex-col items-start gap-3">
              <FormLabel className="font-semibold">{dict('start.chooseMode.title')}</FormLabel>
              <FormControl>
                <RadioGroup
                  onValueChange={field.onChange}
                  defaultValue={field.value}
                  className="flex flex-col gap-3"
                >
                  <FormItem className="flex items-center space-x-2 space-y-0">
                    <FormControl>
                      <RadioGroupItem
                        value={REG_MODE.EXPRESS}
                        data-testid={RadioDataTestId.Registration_Start_Radio_Express}
                      />
                    </FormControl>
                    <FormLabel className="inline-flex cursor-pointer select-none items-center gap-1.5 align-middle font-normal">
                      {dict('start.chooseMode.express.text')}
                      <ActionModuleTooltip>
                        {dict('start.chooseMode.express.tooltip')}
                      </ActionModuleTooltip>
                    </FormLabel>
                  </FormItem>
                  <FormItem className="flex items-center space-x-2 space-y-0">
                    <FormControl>
                      <RadioGroupItem
                        value={REG_MODE.GUIDED}
                        data-testid={RadioDataTestId.Registration_Start_Radio_Guided}
                      />
                    </FormControl>
                    <FormLabel className="inline-flex cursor-pointer select-none items-center gap-1.5 align-middle font-normal">
                      {dict('start.chooseMode.guided.text')}
                      <ActionModuleTooltip>
                        {dict('start.chooseMode.guided.tooltip')}
                      </ActionModuleTooltip>
                    </FormLabel>
                  </FormItem>
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}

/** How long the node may still stake SESH, and what a SESH contract filling too late does. */
function GrandfatheringDeadline({
  expiry,
  beneficiary,
  symbol,
  newSymbol,
}: { expiry: bigint; beneficiary: string; symbol: string; newSymbol: string }) {
  const { dict } = useRegistrationWizard();
  const deadline = useMemo(() => new Date(Number(expiry) * 1000), [expiry]);
  const remaining = useRelativeTime(deadline);
  return (
    <div
      className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
      data-testid={SpecialDataTestId.Registration_Grandfathering_Deadline}
    >
      {dict.rich('start.chooseToken.grandfathered', {
        symbol,
        newSymbol,
        remaining: remaining ?? '',
        deadline: formatDate(deadline, { dateStyle: 'long', timeStyle: 'short' }),
        beneficiary,
        b: (chunks) => <b>{chunks}</b>,
        address: (chunks) => <span className="break-all">{chunks}</span>,
      })}
    </div>
  );
}
