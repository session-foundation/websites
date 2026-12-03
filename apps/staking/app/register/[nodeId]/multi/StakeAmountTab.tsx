import {
  REGISTRATION_QUERY_PARAM,
  tokenAmountsFor,
  useRegistrationWizard,
} from '@/app/register/[nodeId]/Registration';
import { REG_MODE, REG_TAB } from '@/app/register/[nodeId]/types';
import { StakeAmountField } from '@/components/Form/StakeAmountField';
import { useGatedToken } from '@/components/StakingTokenGate';
import { useDecimalDelimiter } from '@/lib/locale-client';
import { ButtonDataTestId, InputDataTestId } from '@/testing/data-test-ids';
import { Form, FormField } from '@session/ui/components/ui/form';
import { Button } from '@session/ui/ui/button';
import { stringToBigInt } from '@session/util-crypto/maths';
import { useMount } from '@session/util-react/hooks/useMount';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';

const FIELD_NAME = 'stakeAmount';

export function StakeAmountTab() {
  const { formMulti, changeTab, mode, setBackButtonClickCallback, pushQueryParam, address } =
    useRegistrationWizard();
  const stakingToken = useGatedToken();
  const amounts = tokenAmountsFor(stakingToken);

  const dictConfirm = useTranslations('actionModules.registration.shared.buttonConfirm');
  const dictContinue = useTranslations('actionModules.registration.shared.buttonContinue');

  const decimalDelimiter = useDecimalDelimiter();

  const stakeAmount = formMulti.watch(FIELD_NAME);
  const initial = useRef<string>(stakeAmount);

  const handleBackButtonClick = () => {
    if (mode === REG_MODE.EDIT) {
      formMulti.setValue(FIELD_NAME, initial.current);
    }
  };

  /**
   * This handleSubmit function isn't a real form submit, it's just a way to
   * update the query params and navigate to the next tab. Because it isn't
   * a real form submit, the stakeAmount value must be fetched and live validation
   * state checked. This mimics the form submit behaviour but only for the stakeAmount field.
   */
  const handleSubmit = () => {
    if (formMulti.getFieldState(FIELD_NAME).invalid) return;

    const reservedContributors = formMulti.getValues('reservedContributors');
    const stakeAmount = formMulti.getValues('stakeAmount');

    reservedContributors[0] = {
      addr: address,
      amount: stringToBigInt(stakeAmount, amounts.decimals, decimalDelimiter),
    };

    formMulti.setValue('reservedContributors', reservedContributors);

    // TODO: check if this causes a reserved slot error and send to that tab if it does
    //  (for edits once we make advanced editing allowed)

    pushQueryParam(REGISTRATION_QUERY_PARAM.STAKE_AMOUNT, stakeAmount);
    changeTab(mode === REG_MODE.EDIT ? REG_TAB.SUBMIT_MULTI : REG_TAB.OPERATOR_FEE);
  };

  useMount(() => {
    formMulti.trigger(FIELD_NAME);
    setBackButtonClickCallback(() => handleBackButtonClick);
    return () => setBackButtonClickCallback(null);
  });

  return (
    <div className="flex w-full flex-col gap-6">
      <Form {...formMulti}>
        <form className="flex w-full flex-col gap-6" onSubmit={handleSubmit}>
          <FormField
            control={formMulti.control}
            name={FIELD_NAME}
            render={({ field }) => (
              <StakeAmountField
                minStake={amounts.minOperatorStake}
                maxStake={amounts.fullStake}
                token={stakingToken}
                watchedStakeAmount={stakeAmount}
                disabled={formMulti.watch('reservedContributors').length > 1}
                field={field}
                dataTestId={InputDataTestId.Registration_Stake_Amount}
                dataTestIds={{
                  buttonMin: ButtonDataTestId.Registration_Stake_Amount_Min,
                  buttonMax: ButtonDataTestId.Registration_Stake_Amount_Max,
                  slider0: ButtonDataTestId.Registration_Stake_Amount_Slider_0,
                  slider25: ButtonDataTestId.Registration_Stake_Amount_Slider_25,
                  slider50: ButtonDataTestId.Registration_Stake_Amount_Slider_50,
                  slider75: ButtonDataTestId.Registration_Stake_Amount_Slider_75,
                  slider100: ButtonDataTestId.Registration_Stake_Amount_Slider_100,
                  sliderMin: ButtonDataTestId.Registration_Stake_Amount_Slider_Min,
                  sliderMax: ButtonDataTestId.Registration_Stake_Amount_Slider_Max,
                }}
              />
            )}
          />
        </form>
      </Form>
      <Button
        data-testid={ButtonDataTestId.Registration_Stake_Amount_Continue}
        aria-label={(mode === REG_MODE.EDIT ? dictConfirm : dictContinue)('aria')}
        disabled={formMulti.getFieldState(FIELD_NAME).invalid}
        onClick={handleSubmit}
      >
        {(mode === REG_MODE.EDIT ? dictConfirm : dictContinue)('text')}
      </Button>
    </div>
  );
}
