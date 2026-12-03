import {
  type MultiRegistrationFormSchema,
  REGISTRATION_QUERY_PARAM,
  tokenAmountsFor,
  useRegistrationWizard,
} from '@/app/register/[nodeId]/Registration';
import { REG_MODE, REG_TAB } from '@/app/register/[nodeId]/types';
import {
  EthereumAddressField,
  getEthereumAddressFormFieldSchema,
} from '@/components/Form/EthereumAddressField';
import {
  type GetStakeAmountFormFieldSchemaArgs,
  StakeAmountField,
  getStakeAmountFormFieldSchema,
} from '@/components/Form/StakeAmountField';
import { ReservedStakesTable } from '@/components/ReservedStakesTable';
import { useGatedToken } from '@/components/StakingTokenGate';
import type { ReservedContributorStruct } from '@/hooks/useCreateOpenNodeRegistration';
import { SESSION_NODE } from '@/lib/constants';
import { useDecimalDelimiter } from '@/lib/locale-client';
import { getContributionRangeFromContributors } from '@/lib/maths';
import { ButtonDataTestId, InputDataTestId } from '@/testing/data-test-ids';
import { zodResolver } from '@hookform/resolvers/zod';
import { PlusIcon } from '@session/ui/icons/PlusIcon';
import { cn } from '@session/ui/lib/utils';
import { Button } from '@session/ui/ui/button';
import { Form, FormField, useForm } from '@session/ui/ui/form';
import { isEthereumAddress } from '@session/util-crypto/keys';
import { bigIntToString, stringToBigInt } from '@session/util-crypto/maths';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';
import { safeTrySync } from '@session/util-js/try';
import { useMount } from '@session/util-react/hooks/useMount';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { isAddress } from 'viem';
import { z } from 'zod';

export const getContributionRangeFromReservedContributorStructs = (
  contributors: Array<ReservedContributorStruct> = [],
  fullStake?: bigint
) => {
  return getContributionRangeFromContributors(
    contributors
      .map((slot) => {
        return {
          address: slot.addr,
          amount: slot.amount,
          reserved: slot.amount,
          beneficiary_address: slot.addr,
        };
      })
      .filter((v) => v !== null),
    fullStake
  );
};

export const isValidReservedSlot = (slot: object | null): slot is ReservedContributorStruct => {
  if (!slot || !('addr' in slot) || !('amount' in slot)) return false;

  if (typeof slot.addr !== 'string' || !isAddress(slot.addr)) return false;

  return typeof slot.amount === 'bigint';
};

export const isValidReservedSlots = (
  slots: Array<object | null>,
  fullStake?: bigint
): slots is Array<ReservedContributorStruct> => {
  if (!Array.isArray(slots)) return false;

  if (slots.length === 0) return true;

  const contributors: Array<ReservedContributorStruct> = [];

  for (const slot of slots) {
    if (!isValidReservedSlot(slot)) return false;

    const { minStake, maxStake } = getContributionRangeFromReservedContributorStructs(
      contributors,
      fullStake
    );

    if (slot.amount < minStake || slot.amount > maxStake) {
      return false;
    }

    contributors.push(slot);
  }

  return true;
};

export const getReservedStakeSchema = ({ amount }: { amount: GetStakeAmountFormFieldSchemaArgs }) =>
  z.object({
    addr: getEthereumAddressFormFieldSchema({ required: true }),
    amount: getStakeAmountFormFieldSchema(amount),
  });

export type ReservedStakeSchema = z.infer<ReturnType<typeof getReservedStakeSchema>>;

export function ReserveSlotsInputTab() {
  const [isNewSlotFormVisible, setIsNewSlotFormVisible] = useState<boolean>(false);
  const [isEditingExistingSlot, setIsEditingExistingSlot] = useState<boolean>(false);

  const { formMulti, changeTab, mode, setBackButtonClickCallback, pushQueryParam } =
    useRegistrationWizard();
  const stakingToken = useGatedToken();
  const amounts = tokenAmountsFor(stakingToken);

  const reservedStakes = formMulti.watch('reservedContributors');
  const { minStake, maxStake, totalStaked } = getContributionRangeFromReservedContributorStructs(
    reservedStakes,
    amounts.fullStake
  );

  const initialReservedStakes = useRef<Array<ReservedContributorStruct>>(reservedStakes);

  const dict = useTranslations('actionModules.registration.reserveSlotsInput');
  const dictAddress = useTranslations('actionModules.ethAddress.validation');
  const dictConfirm = useTranslations('actionModules.registration.shared.buttonConfirm');
  const dictStakeAmount = useTranslations('actionModules.stakeAmount.validation');

  const handleBackButtonClick = () => {
    if (mode === REG_MODE.EDIT) {
      formMulti.setValue('reservedContributors', initialReservedStakes.current);
    }
  };

  /**
   * react-hook-form can't recompute the default value of the slot amount field, which we need
   * as it changes now that a new slot is added. After resetting we need to recompute the value
   * and explicitly set it.
   */
  const recomputeFormDefaultsAndReset = (newSlots: Array<ReservedContributorStruct>) => {
    formSlot.reset();
    const { minStake } = getContributionRangeFromReservedContributorStructs(
      newSlots,
      amounts.fullStake
    );
    formSlot.setValue('amount', bigIntToString(minStake, amounts.decimals, decimalDelimiter));
  };

  const handleSubmit = (data: MultiRegistrationFormSchema) => {
    const [err] = safeTrySync(() =>
      pushQueryParam(
        REGISTRATION_QUERY_PARAM.RESERVED_CONTRIBUTORS,
        JSON.stringify(data.reservedContributors, (_, v) =>
          typeof v === 'bigint' ? v.toString() : v
        )
      )
    );

    if (err) {
      console.error(err);
    }

    changeTab(mode === REG_MODE.EDIT ? REG_TAB.SUBMIT_MULTI : REG_TAB.AUTO_ACTIVATE);
  };

  const decimalDelimiter = useDecimalDelimiter();

  const formSlot = useForm<ReservedStakeSchema>({
    resolver: zodResolver(
      getReservedStakeSchema({
        amount: {
          isOperator: false,
          decimalDelimiter,
          decimals: amounts.decimals,
          minStake,
          maxStake,
          underMinMessage: dict('validation.underMin', {
            min: amounts.formatNoRounding(minStake),
          }),
          underMinOperatorMessage: dictStakeAmount('underMinOperator', {
            min: amounts.formatNoRounding(minStake),
          }),
          overMaxMessage: dict('validation.overMax', {
            max: amounts.formatNoRounding(maxStake),
          }),
        },
      })
    ),
    defaultValues: {
      addr: '',
      amount: bigIntToString(minStake, amounts.decimals, decimalDelimiter),
    },
    reValidateMode: 'onChange',
    mode: 'onChange',
  });

  const handleSubmitSlot = (data: ReservedStakeSchema) => {
    if (!data.addr || !isEthereumAddress(data.addr)) {
      formSlot.setError('addr', {
        type: 'manual',
        message: dictAddress('invalidAddress'),
      });
      return;
    }

    const address = data.addr;

    if (reservedStakes.find((slot) => areEthereumAddressesEqual(slot.addr, address))) {
      formSlot.setError('addr', {
        type: 'manual',
        message: dict('validation.addressAlreadyUsed'),
      });
      return;
    }

    const [errBigInt, stakeAmount] = safeTrySync(() =>
      stringToBigInt(data.amount, amounts.decimals)
    );

    if (errBigInt) {
      formMulti.setError('root', {
        type: 'manual',
        message: dictStakeAmount('incorrectFormat'),
      });
      return;
    }

    const slot = { addr: address, amount: stakeAmount };

    if (!isValidReservedSlot(slot)) {
      formSlot.setError('amount', {
        type: 'manual',
        message: dict('validation.slotInvalid'),
      });
      return;
    }

    const newSlots = [...reservedStakes, slot];

    if (!isValidReservedSlots(newSlots, amounts.fullStake)) {
      formMulti.setError('root', {
        type: 'manual',
        message: dict('validation.invalidReservedSlots'),
      });
      return;
    }

    formMulti.setValue('reservedContributors', newSlots);
    setIsNewSlotFormVisible(false);
    setIsEditingExistingSlot(false);
    recomputeFormDefaultsAndReset(newSlots);
  };

  const handleRemoveSlot = (i: number) => {
    /**
     * NOTE: Only the last slot can be removed. TODO: investigate if we can do out of order removals as this is better UX.
     */
    const newSlots = reservedStakes.filter((_, j) => i !== j);

    formMulti.setValue('reservedContributors', newSlots);
    recomputeFormDefaultsAndReset(newSlots);
  };

  const handleEditSlot = (i: number) => {
    /**
     * NOTE: Only the last slot can be edited. TODO: investigate if we can do out of order editing as this is better UX.
     */
    const slot = reservedStakes[i];

    if (!slot) {
      console.error('Slot not found in reserved slots array. Cannot edit slot.');
      return;
    }

    const newSlots = reservedStakes.filter((_, j) => i !== j);

    formMulti.setValue('reservedContributors', newSlots);
    recomputeFormDefaultsAndReset(newSlots);
    formSlot.setValue('amount', bigIntToString(slot.amount, amounts.decimals, decimalDelimiter));
    formSlot.setValue('addr', slot.addr);
    setIsEditingExistingSlot(true);
    setIsNewSlotFormVisible(true);
  };

  useMount(() => {
    setBackButtonClickCallback(() => handleBackButtonClick);
    return () => setBackButtonClickCallback(null);
  });

  const canReserveSlots =
    reservedStakes.length < SESSION_NODE.MAX_CONTRIBUTORS && totalStaked < amounts.fullStake;

  return (
    <div className="flex w-full flex-col gap-6">
      <ReservedStakesTable
        token={stakingToken}
        reservedStakes={reservedStakes}
        editRowOnClick={handleEditSlot}
        removeRowOnClick={handleRemoveSlot}
        actionButton={
          canReserveSlots && !isNewSlotFormVisible ? (
            <Button
              variant="default"
              rounded="full"
              size="icon"
              onClick={() => setIsNewSlotFormVisible(true)}
              disabled={reservedStakes.length === SESSION_NODE.MAX_CONTRIBUTORS}
              data-testid={ButtonDataTestId.Registration_Reserved_Stakes_Add_Slot}
            >
              <PlusIcon className="h-4 w-4 fill-session-text" />
            </Button>
          ) : null
        }
        isEditable
      >
        <Form {...formSlot}>
          <form
            className={cn('flex w-full flex-col gap-6 p-6', isNewSlotFormVisible ? '' : 'hidden')}
            onSubmit={formSlot.handleSubmit(handleSubmitSlot)}
          >
            <FormField
              control={formSlot.control}
              name="addr"
              render={({ field }) => (
                <EthereumAddressField
                  // @ts-expect-error -- TODO: type this
                  field={field}
                  label={dict('address')}
                  tooltip={dict('addressDescription')}
                  dataTestId={InputDataTestId.Registration_Reserved_Stake_Address}
                />
              )}
            />
            <FormField
              control={formSlot.control}
              name={'amount'}
              render={({ field }) => (
                <StakeAmountField
                  token={stakingToken}
                  minStake={minStake}
                  maxStake={maxStake}
                  watchedStakeAmount={formSlot.watch('amount')}
                  stakeAmountDescription={dict('stakeAmountDescription')}
                  field={field}
                  dataTestId={InputDataTestId.Registration_Reserved_Stake_Amount}
                  ignoreBalance
                  dataTestIds={{
                    buttonMin: ButtonDataTestId.Registration_Reserved_Stake_Amount_Min,
                    buttonMax: ButtonDataTestId.Registration_Reserved_Stake_Amount_Max,
                    slider0: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_0,
                    slider25: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_25,
                    slider50: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_50,
                    slider75: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_75,
                    slider100: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_100,
                    sliderMin: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_Min,
                    sliderMax: ButtonDataTestId.Registration_Reserved_Stake_Amount_Slider_Max,
                  }}
                />
              )}
            />
            <Button
              variant={isEditingExistingSlot ? 'destructive' : 'destructive-outline'}
              aria-label={dict(
                isEditingExistingSlot ? 'buttonDeleteCancel.aria' : 'buttonCancel.aria'
              )}
              onClick={() => setIsNewSlotFormVisible(false)}
              data-testid={ButtonDataTestId.Registration_Reserved_Stakes_Cancel_Slot}
            >
              {dict(isEditingExistingSlot ? 'buttonDeleteCancel.text' : 'buttonCancel.text')}
            </Button>
            <Button
              data-testid={ButtonDataTestId.Registration_Reserved_Stakes_Confirm_Slot}
              aria-label={dict(
                isEditingExistingSlot ? 'buttonConfirmEdit.aria' : 'buttonConfirm.aria'
              )}
              disabled={!formSlot.formState.isValid}
              onClick={formSlot.handleSubmit(handleSubmitSlot)}
            >
              {dict(isEditingExistingSlot ? 'buttonConfirmEdit.text' : 'buttonConfirm.text')}
            </Button>
          </form>
        </Form>
      </ReservedStakesTable>
      {!isNewSlotFormVisible ? (
        <Button
          data-testid={ButtonDataTestId.Registration_Reserved_Stakes_Confirm}
          aria-label={dictConfirm('aria')}
          disabled={formMulti.getFieldState('reservedContributors').invalid || isNewSlotFormVisible}
          onClick={formMulti.handleSubmit(handleSubmit)}
        >
          {dictConfirm('text')}
        </Button>
      ) : null}
    </div>
  );
}
