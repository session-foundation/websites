import { useVestingUnstakedBalance } from '@/app/vested-stakes/modules/VestingUnstakedBalanceModule';
import { ActionModuleTooltip } from '@/components/ActionModule';
import { GetNewTokenNote } from '@/components/GetNewTokenNote';
import { type DecimalDelimiter, useDecimalDelimiter } from '@/lib/locale-client';
import { useActiveVestingContract } from '@/providers/vesting-provider';
import type { ButtonDataTestId, InputDataTestId } from '@/testing/data-test-ids';
import {
  STAKING_LANE,
  type StakingToken,
  formatTokenBigInt,
  useStakingTokenBalance,
} from '@session/contracts/hooks/StakingTokens';
import { Button } from '@session/ui/ui/button';
import { FormControl, FormItem, FormMessage } from '@session/ui/ui/form';
import { Input } from '@session/ui/ui/input';
import { Slider, SliderLineCircle } from '@session/ui/ui/slider';
import { AlertTooltip } from '@session/ui/ui/tooltip';
import { bigIntToNumber, bigIntToString, stringToBigInt } from '@session/util-crypto/maths';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useTranslations } from 'next-intl';
import { forwardRef } from 'react';
import { z } from 'zod';

export type GetStakeAmountFormFieldSchemaArgs = {
  minStake: bigint;
  maxStake: bigint;
  isOperator?: boolean;
  decimalDelimiter: DecimalDelimiter;
  underMinMessage: string;
  underMinOperatorMessage: string;
  overMaxMessage: string;
  /** The staked token's decimals */
  decimals: number;
};

export const getStakeAmountFormFieldSchema = ({
  minStake,
  maxStake,
  isOperator,
  decimalDelimiter,
  underMinMessage,
  underMinOperatorMessage,
  overMaxMessage,
  decimals,
}: GetStakeAmountFormFieldSchemaArgs) => {
  return z
    .string()
    .regex(/^[0-9]*[.,]?[0-9]*$/)
    .refine((value) => stringToBigInt(value, decimals, decimalDelimiter) >= minStake, {
      message: isOperator ? underMinOperatorMessage : underMinMessage,
    })
    .refine((value) => stringToBigInt(value, decimals, decimalDelimiter) <= maxStake, {
      message: overMaxMessage,
    });
};

export type StakeAmountFieldProps = {
  dataTestId: InputDataTestId;
  dataTestIds: {
    buttonMin: ButtonDataTestId;
    buttonMax: ButtonDataTestId;
    slider0: ButtonDataTestId;
    slider25: ButtonDataTestId;
    slider50: ButtonDataTestId;
    slider75: ButtonDataTestId;
    slider100: ButtonDataTestId;
    sliderMin: ButtonDataTestId;
    sliderMax: ButtonDataTestId;
  };
  disabled?: boolean;
  // biome-ignore lint/suspicious/noExplicitAny: This is fine for now TODO: resolve properly
  field: any;
  maxStake: bigint;
  minStake: bigint;
  stickiness?: number;
  watchedStakeAmount: string;
  stakeAmountDescription?: string;
  ignoreBalance?: boolean;
  /** The part of the amount the wallet has staked already, when the field edits an existing stake. */
  alreadyStaked?: bigint;
  token: StakingToken;
};

const stakeAmountLeadingZerosRegex = /^0+(?=\d)/;
const stakeAmountNumericAndDelimitersRegex = /[^0-9.,]/g;

export const StakeAmountField = forwardRef<HTMLInputElement, StakeAmountFieldProps>(
  (
    {
      dataTestId,
      dataTestIds,
      disabled,
      field,
      maxStake,
      minStake,
      stickiness = 400,
      watchedStakeAmount,
      stakeAmountDescription,
      ignoreBalance,
      alreadyStaked = 0n,
      token,
      ...props
    },
    ref
  ) => {
    const dictionary = useTranslations('general');
    const dictionaryStakeAmount = useTranslations('actionModules.registration.stakeAmount');
    const actionModuleSharedDictionary = useTranslations('actionModules.shared');
    const { isConnected } = useWallet();

    const { value, onChange } = field;
    const decimalDelimiter = useDecimalDelimiter();
    const { formattedAmount: balanceVesting, amount: balanceVestingValue } =
      useVestingUnstakedBalance();
    const activeVestingContract = useActiveVestingContract();

    const { value: tokenBalanceValue, formatted: tokenBalance } = useStakingTokenBalance(token);
    const decimals = token.decimals;
    const fullStake = token.requirement;
    const formatAmount = (amount: bigint | null | undefined, maxDecimals?: number) =>
      formatTokenBigInt(amount, token, maxDecimals);
    const formatAmountNoRounding = (amount: bigint | null | undefined) =>
      formatTokenBigInt(amount, token, token.decimals);

    const balanceValue = activeVestingContract ? balanceVestingValue : tokenBalanceValue;
    // The wallet only pays what an amount adds to its stake.
    const toPay = (amount: bigint) => (amount > alreadyStaked ? amount - alreadyStaked : 0n);
    const typedToPay = watchedStakeAmount
      ? toPay(stringToBigInt(watchedStakeAmount, decimals))
      : 0n;
    const knownBalance = ignoreBalance ? undefined : balanceValue;
    const isOverBalance = knownBalance !== undefined && knownBalance < typedToPay;
    const isMinimumOverBalance = knownBalance !== undefined && knownBalance < toPay(minStake);
    const balance = activeVestingContract ? balanceVesting : tokenBalance;

    const fullStakeString = bigIntToString(fullStake, decimals, decimalDelimiter);
    const thousandsSeparator = decimalDelimiter === '.' ? ',' : '.';
    const formatInputText = (value: string) => {
      if (value === '0') return '0';
      // Remove non-numeric characters and non-decimal delimiters
      let formattedValue = value.replace(stakeAmountNumericAndDelimitersRegex, '');

      // Remove thousands separators
      if (formattedValue.includes(thousandsSeparator)) {
        formattedValue = formattedValue.replaceAll(thousandsSeparator, '');
      }

      // Remove any leading zeroes except when its `0.` leaving 1 zero if it's all zeros.
      if (formattedValue.startsWith('0') && !formattedValue.startsWith('0.')) {
        formattedValue = formattedValue.replace(stakeAmountLeadingZerosRegex, '');
      }

      // Remove all but the first decimal delimiter
      if (formattedValue.includes(decimalDelimiter)) {
        const [first, ...rest] = formattedValue.split(decimalDelimiter);

        const decimalValue = rest.join('').slice(0, decimals);

        formattedValue = `${first}${decimalDelimiter}${decimalValue}`;
        // If the value is greater than the full stake, return the full stake
      }

      if (stringToBigInt(formattedValue, decimals, decimalDelimiter) > fullStake) {
        return fullStakeString;
      }

      return formattedValue;
    };

    return (
      <FormItem className="flex flex-col">
        <FormControl>
          <div className="flex w-full flex-col items-center gap-2">
            <div className="flex w-full flex-col flex-wrap justify-between gap-2 text-nowrap md:flex-row">
              <span className="inline-flex items-center gap-2 text-nowrap align-middle">
                {actionModuleSharedDictionary('stakeAmount')}
                <ActionModuleTooltip>
                  {stakeAmountDescription ??
                    actionModuleSharedDictionary('stakeAmountDescription', {
                      tokenSymbol: token.symbol,
                    })}
                </ActionModuleTooltip>
                {isOverBalance ? (
                  <AlertTooltip
                    tooltipContent={dictionary('error.InsufficientBalance', {
                      tokenSymbol: token.symbol,
                      walletAmount: balance,
                      tokenAmount: formatAmount(typedToPay),
                    })}
                  />
                ) : null}
              </span>
              <div className="self-end">
                <Button
                  size="xs"
                  rounded="lg"
                  variant="ghost"
                  type="button"
                  className="gap-1 px-2"
                  disabled={disabled}
                  data-testid={dataTestIds.buttonMin}
                  onClick={() =>
                    onChange(formatInputText(bigIntToString(minStake, decimals, decimalDelimiter)))
                  }
                >
                  {dictionaryStakeAmount.rich('min', {
                    min: formatAmountNoRounding(minStake),
                  })}
                </Button>
                {'|'}
                <Button
                  size="xs"
                  rounded="lg"
                  variant="ghost"
                  type="button"
                  className="gap-1 px-2"
                  disabled={disabled}
                  data-testid={dataTestIds.buttonMax}
                  onClick={() =>
                    onChange(formatInputText(bigIntToString(maxStake, decimals, decimalDelimiter)))
                  }
                >
                  {dictionaryStakeAmount.rich('max', {
                    max: formatAmountNoRounding(maxStake),
                  })}
                </Button>
              </div>
            </div>
            <Input
              placeholder={bigIntToString(maxStake, decimals)}
              disabled={!isConnected || disabled}
              className="w-full rounded-lg border-[#668C83] border-[2px] border-opacity-80 px-4 py-8 text-3xl shadow-md"
              {...field}
              value={value}
              onChange={(e) => onChange(formatInputText(e.target.value))}
              onPaste={(e) => {
                e.preventDefault();
                e.stopPropagation();
                return onChange(formatInputText(e.clipboardData.getData('text/plain')));
              }}
              ref={ref}
              data-testid={dataTestId}
              {...props}
            />
            <Slider
              className="my-2"
              max={bigIntToNumber(fullStake, decimals)}
              step={1}
              disabled={disabled}
              value={[bigIntToNumber(stringToBigInt(value, decimals, decimalDelimiter), decimals)]}
              dataTestIds={{
                slider0: dataTestIds.slider0,
                slider25: dataTestIds.slider25,
                slider50: dataTestIds.slider50,
                slider75: dataTestIds.slider75,
                slider100: dataTestIds.slider100,
              }}
              onValueChange={([val]) => {
                if (!val) return;

                const distanceToMax = Math.abs(bigIntToNumber(maxStake, decimals) - val);
                if (distanceToMax < stickiness) {
                  return onChange(bigIntToString(maxStake, decimals, decimalDelimiter));
                }

                const distanceToMin = Math.abs(bigIntToNumber(minStake, decimals) - val);
                if (distanceToMin < stickiness) {
                  return onChange(bigIntToString(minStake, decimals, decimalDelimiter));
                }

                if (val < stickiness) {
                  return onChange('0');
                }

                const distanceTo50 = Math.abs(bigIntToNumber(fullStake, decimals) / 2 - val);
                if (distanceTo50 < stickiness) {
                  return onChange(
                    bigIntToString(fullStake / BigInt(2), decimals, decimalDelimiter)
                  );
                }

                const distanceTo25 = Math.abs(bigIntToNumber(fullStake, decimals) / 4 - val);
                if (distanceTo25 < stickiness) {
                  return onChange(
                    bigIntToString(fullStake / BigInt(4), decimals, decimalDelimiter)
                  );
                }

                const distanceTo75 = Math.abs((bigIntToNumber(fullStake, decimals) / 4) * 3 - val);
                if (distanceTo75 < stickiness) {
                  return onChange(
                    bigIntToString((fullStake / BigInt(4)) * BigInt(3), decimals, decimalDelimiter)
                  );
                }

                const distanceTo100 = Math.abs(
                  (bigIntToNumber(fullStake, decimals) / 100) * 100 - val
                );
                if (distanceTo100 < stickiness) {
                  return onChange(
                    bigIntToString(
                      (fullStake / BigInt(100)) * BigInt(100),
                      decimals,
                      decimalDelimiter
                    )
                  );
                }

                return onChange(val.toString());
              }}
            >
              <SliderLineCircle
                variant="blue"
                strokeVariant="blue"
                data-testid={dataTestIds.sliderMax}
                style={{
                  left: `calc(${(bigIntToNumber(maxStake, decimals) / bigIntToNumber(fullStake, decimals)) * 100}% - 8px)`,
                }}
              />
              <SliderLineCircle
                variant="blue"
                strokeVariant="blue"
                data-testid={dataTestIds.sliderMin}
                style={{
                  left: `calc(${(bigIntToNumber(minStake, decimals) / bigIntToNumber(fullStake, decimals)) * 100}%)`,
                }}
              />
            </Slider>
          </div>
        </FormControl>
        <FormMessage />
        {/* The amount starts at the balance, so a wallet under the minimum never types more than it has. */}
        {token.lane === STAKING_LANE.NEW_TOKEN && (isOverBalance || isMinimumOverBalance) ? (
          <GetNewTokenNote symbol={token.symbol} />
        ) : null}
      </FormItem>
    );
  }
);
