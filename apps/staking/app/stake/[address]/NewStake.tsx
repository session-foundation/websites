import { ErrorTab } from '@/app/register/[nodeId]/shared/ErrorTab';
import { ContributeFundsFeeActionModuleRow } from '@/app/stake/[address]/ContributeFundsFeeActionModuleRow';
import { StakeInfo, getContributionRangeForWallet } from '@/app/stake/[address]/StakeInfo';
import { StakeNotice } from '@/app/stake/[address]/StakeNotice';
import { SubmitContributeFunds } from '@/app/stake/[address]/SubmitContributeFunds';
import { SubmitContributeFundsVesting } from '@/app/stake/[address]/SubmitContributeFundsVesting';
import { ActionModuleRow } from '@/components/ActionModule';
import type { ErrorBoxProps } from '@/components/Error/ErrorBox';
import {
  EthereumAddressField,
  type GetEthereumAddressFormFieldSchemaArgs,
  getEthereumAddressFormFieldSchema,
} from '@/components/Form/EthereumAddressField';
import {
  type GetStakeAmountFormFieldSchemaArgs,
  StakeAmountField,
  getStakeAmountFormFieldSchema,
} from '@/components/Form/StakeAmountField';
import { WalletInteractionButtonWithLocales } from '@/components/WalletInteractionButtonWithLocales';
import { useBannedRewardsAddresses } from '@/hooks/useBannedRewardsAddresses';
import type { UseContributeStakeToOpenNodeParams } from '@/hooks/useContributeStakeToOpenNode';
import { PREFERENCE, SESSION_NODE_MIN_STAKE_MULTI_OPERATOR } from '@/lib/constants';
import { NEXT_PUBLIC_TESTNET } from '@/lib/env';
import { REMOTE_FEATURE_FLAG } from '@/lib/feature-flags';
import { useRemoteFeatureFlagQuery } from '@/lib/feature-flags-client';
import { useTOS } from '@/providers/tos-provider';
import { useDecimalDelimiter } from '@/lib/locale-client';
import { useUser } from '@/providers/user-provider';
import { useVesting } from '@/providers/vesting-provider';
import { ButtonDataTestId, InputDataTestId } from '@/testing/data-test-ids';
import { zodResolver } from '@hookform/resolvers/zod';
import { SENT_DECIMALS, SENT_SYMBOL } from '@session/contracts';
import { formatSENTBigIntNoRounding } from '@session/contracts/hooks/Token';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { EditButton } from '@session/ui/components/EditButton';
import { PubKey } from '@session/ui/components/PubKey';
import { cn } from '@session/ui/lib/utils';
import { Button } from '@session/ui/ui/button';
import { Form, FormErrorMessage, FormField, useForm } from '@session/ui/ui/form';
import { isEthereumAddress } from '@session/util-crypto/keys';
import { bigIntMin, bigIntToString, stringToBigInt } from '@session/util-crypto/maths';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';
import { safeTrySync } from '@session/util-js/try';
import { useWalletTokenBalance } from '@session/wallet/components/WalletButton';
import { useWallet } from '@session/wallet/hooks/useWallet';
import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { useEffect, useMemo, useState } from 'react';
import { usePreferences } from 'usepref';
import { formatUnits, isAddress, isAddressEqual } from 'viem';
import { arbitrum } from 'viem/chains';
import type { StakeOrder } from './stakeOrder';
import { z } from 'zod';

const StakeFunding = dynamic(() => import('./StakeFunding'), { ssr: false });

type GetStakeFormSchemaArgs = {
  stakeAmount: GetStakeAmountFormFieldSchemaArgs;
  rewardsAddress: GetEthereumAddressFormFieldSchemaArgs;
};

export const getStakeFormSchema = ({ stakeAmount, rewardsAddress }: GetStakeFormSchemaArgs) =>
  z.object({
    rewardsAddress: getEthereumAddressFormFieldSchema(rewardsAddress),
    stakeAmount: getStakeAmountFormFieldSchema(stakeAmount),
  });

export type StakeFormSchema = z.infer<ReturnType<typeof getStakeFormSchema>>;

export function NewStake({
  contract,
  refetch,
}: {
  contract: ContributionContract;
  refetch: () => void;
}) {
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const { getItem } = usePreferences();
  const [acceptedNotice, setAcceptedNotice] = useState<boolean>(
    !!getItem(PREFERENCE.INFO_NOTICE_DONT_SHOW_STAKE)
  );
  const [stakingParams, setStakingParams] = useState<
    (UseContributeStakeToOpenNodeParams & { funding?: StakeOrder }) | null
  >(null);

  const { activeAddress, connectedAddress } = useUser();
  const { activeContract: vestingContract, isLoading } = useVesting();

  const bannedRewardsAddresses = useBannedRewardsAddresses();

  const dictionary = useTranslations('actionModules.staking');
  const dictGeneral = useTranslations('general');
  const dictionaryShared = useTranslations('actionModules.shared');

  const dictionaryStakeAmount = useTranslations('actionModules.stakeAmount.validation');
  const dictionaryRewardsAddress = useTranslations('actionModules.rewardsAddress.validation');

  const decimalDelimiter = useDecimalDelimiter();

  const isOperator = useMemo(
    () => areEthereumAddressesEqual(contract.operator_address, activeAddress),
    [activeAddress, contract.operator_address]
  );

  const { value: balanceValue, refetch: refreshBalance } = useWalletTokenBalance();
  const { chainId } = useWallet();
  const acceptedTerms = useTOS();
  const { enabled: disabled, isLoading: checking } = useRemoteFeatureFlagQuery(
    REMOTE_FEATURE_FLAG.DISABLE_NODE_STAKING_MULTI
  );
  const canFund =
    !NEXT_PUBLIC_TESTNET &&
    !vestingContract &&
    !isLoading &&
    acceptedTerms &&
    !disabled &&
    !checking &&
    contract.status === CONTRIBUTION_CONTRACT_STATUS.OpenForPublicContrib &&
    connectedAddress &&
    areEthereumAddressesEqual(connectedAddress, activeAddress);
  const funding = stakingParams?.funding;

  const { minStake, maxStake } = getContributionRangeForWallet(contract, activeAddress);

  const allowNewStake = minStake > 0n || maxStake > 0n;

  const formSchema = getStakeFormSchema({
    stakeAmount: {
      isOperator,
      decimalDelimiter,
      minStake,
      maxStake,
      underMinMessage: dictionaryStakeAmount('underMin', {
        min: formatSENTBigIntNoRounding(
          isOperator ? SESSION_NODE_MIN_STAKE_MULTI_OPERATOR : minStake
        ),
      }),
      underMinOperatorMessage: dictionaryStakeAmount('underMinOperator', {
        min: formatSENTBigIntNoRounding(SESSION_NODE_MIN_STAKE_MULTI_OPERATOR),
      }),
      overMaxMessage: dictionaryStakeAmount('overMax', {
        max: formatSENTBigIntNoRounding(maxStake),
      }),
    },
    rewardsAddress: {
      required: !!vestingContract,
      bannedAddresses: bannedRewardsAddresses,
    },
  });

  const defaultValues = useMemo(() => {
    return {
      rewardsAddress: vestingContract ? (connectedAddress ?? '') : '',
      stakeAmount: bigIntToString(
        balanceValue ? bigIntMin(maxStake, balanceValue) : maxStake,
        SENT_DECIMALS,
        decimalDelimiter
      ),
    };
  }, [vestingContract, connectedAddress, balanceValue, maxStake, decimalDelimiter]);

  const form = useForm<StakeFormSchema>({
    resolver: zodResolver(formSchema),
    defaultValues,
    reValidateMode: 'onChange',
    mode: 'onChange',
  });

  const onSubmit = (data: StakeFormSchema, resume = false) => {
    if (
      stakingParams ||
      (!NEXT_PUBLIC_TESTNET &&
        (chainId !== arbitrum.id || (!vestingContract && balanceValue === undefined)))
    )
      return;

    // TODO: this should not be required, the schema should infer the type properly but I cant seem to get it to work.
    let rewardsAddress = isEthereumAddress(data.rewardsAddress) ? data.rewardsAddress : undefined;
    if (rewardsAddress) {
      if (
        bannedRewardsAddresses.some(({ address }) =>
          areEthereumAddressesEqual(address, rewardsAddress)
        )
      ) {
        form.setError('root', {
          type: 'manual',
          message: dictionaryRewardsAddress('bannedVestingContract'),
        });
        return;
      }
      // If there is a vesting contract the rewards address is required
    } else if (vestingContract) {
      form.setError('root', {
        type: 'manual',
        message: dictionaryRewardsAddress('invalidAddress'),
      });
      return;
    } else {
      if (!connectedAddress) {
        form.setError('root', {
          type: 'manual',
          message: dictionaryRewardsAddress('invalidAddress'),
        });
        return;
      }
      rewardsAddress = connectedAddress;
    }

    if (!isAddress(rewardsAddress)) {
      form.setError('root', {
        type: 'manual',
        message: dictionaryRewardsAddress('invalidAddress'),
      });
      return;
    }

    const [errBigInt, stakeAmount] = safeTrySync(() =>
      stringToBigInt(data.stakeAmount, SENT_DECIMALS, decimalDelimiter)
    );

    if (errBigInt) {
      form.setError('root', {
        type: 'manual',
        message: dictionaryStakeAmount('incorrectFormat'),
      });
      return;
    }

    const missing =
      !vestingContract && balanceValue !== undefined && stakeAmount > balanceValue
        ? stakeAmount - balanceValue
        : 0n;
    const useFunding = !NEXT_PUBLIC_TESTNET && (resume || missing > 0n);
    if (useFunding && (!canFund || !connectedAddress || balanceValue === undefined)) return;

    setIsSubmitting(true);
    setStakingParams({
      funding:
        useFunding && connectedAddress
          ? {
              owner: connectedAddress,
              node: contract,
              amount: stakeAmount,
              shortfall: resume ? 0n : missing,
              beneficiary: rewardsAddress,
            }
          : undefined,
      stakeAmount,
      contractAddress: contract.address,
      beneficiary: rewardsAddress,
    });
  };

  const handleEdit = () => {
    if (funding) setAcceptedNotice(!!getItem(PREFERENCE.INFO_NOTICE_DONT_SHOW_STAKE));
    setIsSubmitting(false);
    setStakingParams(null);
  };

  const watchedStakeAmount = form.watch('stakeAmount');

  const watchedStakeAmountBigInt = useMemo(() => {
    const [err, amount] = safeTrySync(() =>
      stringToBigInt(watchedStakeAmount, SENT_DECIMALS, decimalDelimiter)
    );
    if (err) return 0n;

    return amount;
  }, [watchedStakeAmount, decimalDelimiter]);

  const shortfall =
    canFund &&
    chainId === arbitrum.id &&
    balanceValue !== undefined &&
    watchedStakeAmountBigInt > balanceValue
      ? watchedStakeAmountBigInt - balanceValue
      : 0n;
  const fundLabel = dictionary('funding.open', { amount: formatUnits(shortfall, SENT_DECIMALS) });

  const watchedRewardsAddress = form.watch('rewardsAddress');

  useEffect(() => {
    if (!isLoading) {
      form.reset(defaultValues);
      /**
       * Trigger the form validation on load and on form reload. This means the user will see an
       * error if they have insufficient balance outside the stake range.
       */
      void form.trigger('stakeAmount');
    }
  }, [isLoading, defaultValues, form]);

  return (
    <StakeInfo contract={contract} isSubmitting={isSubmitting}>
      {activeAddress ? (
        <ContributeFundsFeeActionModuleRow
          contract={contract}
          stakeAmount={funding?.amount ?? watchedStakeAmountBigInt}
          minStake={minStake}
          maxStake={maxStake}
        />
      ) : null}
      {stakingParams ? (
        <>
          <ActionModuleRow
            label={dictionaryShared('rewardsAddress')}
            tooltip={dictionaryShared('rewardsAddressDescription')}
          >
            {funding || watchedRewardsAddress ? (
              <PubKey
                pubKey={funding?.beneficiary ?? watchedRewardsAddress}
                force="collapse"
                alwaysShowCopyButton
                leadingChars={8}
                trailingChars={4}
                className="font-semibold"
              />
            ) : (
              dictGeneral('none')
            )}
            <EditButton
              onClick={handleEdit}
              disabled={isSubmitting}
              data-testid={ButtonDataTestId.Stake_New_Stake_Edit_Rewards_Address}
            />
          </ActionModuleRow>
          <ActionModuleRow
            label={dictionaryShared('stakeAmount')}
            tooltip={dictionaryShared('stakeAmountDescription')}
          >
            <span className="font-semibold">
              {funding
                ? bigIntToString(funding.amount, SENT_DECIMALS, decimalDelimiter)
                : watchedStakeAmount}{' '}
              {SENT_SYMBOL}
            </span>
            <EditButton
              onClick={handleEdit}
              disabled={isSubmitting}
              data-testid={ButtonDataTestId.Stake_New_Stake_Edit_Stake_Amount}
            />
          </ActionModuleRow>
        </>
      ) : null}
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit((data) => onSubmit(data))}
          className={cn(
            activeAddress && !stakingParams && allowNewStake ? 'flex flex-col gap-4' : 'hidden'
          )}
        >
          {!stakingParams ? (
            <FormField
              control={form.control}
              name="stakeAmount"
              render={({ field }) => (
                <StakeAmountField
                  minStake={minStake}
                  maxStake={maxStake}
                  watchedStakeAmount={watchedStakeAmount}
                  field={field}
                  dataTestId={InputDataTestId.Stake_New_Stake_Stake_Amount}
                  dataTestIds={{
                    buttonMin: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Min,
                    buttonMax: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Max,
                    slider0: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_0,
                    slider25: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_25,
                    slider50: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_50,
                    slider75: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_75,
                    slider100: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_100,
                    sliderMin: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_Min,
                    sliderMax: ButtonDataTestId.Stake_New_Stake_Stake_Amount_Slider_Max,
                  }}
                />
              )}
            />
          ) : null}
          {!stakingParams ? (
            <FormField
              control={form.control}
              name="rewardsAddress"
              render={({ field }) => (
                <EthereumAddressField
                  // @ts-expect-error -- TODO: type this
                  field={field}
                  label={dictionary(vestingContract ? 'rewardsAddressVesting' : 'rewardsAddress')}
                  tooltip={dictionary(
                    vestingContract
                      ? 'rewardsAddressVestingDescription'
                      : 'rewardsAddressDescription'
                  )}
                  dataTestId={InputDataTestId.Stake_New_Stake_Rewards_Address}
                />
              )}
            />
          ) : null}
          <WalletInteractionButtonWithLocales
            type="submit"
            className="w-full"
            data-testid={ButtonDataTestId.Stake_Submit_Confirm}
            aria-label={shortfall ? fundLabel : dictionary('buttonStake.aria')}
            disabled={
              !NEXT_PUBLIC_TESTNET &&
              !vestingContract &&
              chainId === arbitrum.id &&
              (balanceValue === undefined || (watchedStakeAmountBigInt > balanceValue && !canFund))
            }
          >
            {shortfall ? fundLabel : dictionary('buttonStake.text')}
          </WalletInteractionButtonWithLocales>
          {canFund && chainId === arbitrum.id && !shortfall && balanceValue !== undefined ? (
            <WalletInteractionButtonWithLocales
              type="button"
              variant="ghost"
              data-testid="button:stake-resume-funding"
              onClick={form.handleSubmit((data) => onSubmit(data, true))}
            >
              {dictionary('funding.resume')}
            </WalletInteractionButtonWithLocales>
          ) : null}
          <FormErrorMessage />
        </form>
      </Form>
      {stakingParams && !acceptedNotice ? (
        <StakeNotice
          onContinue={() => setAcceptedNotice(true)}
          onCancel={() => {
            setIsSubmitting(false);
            setStakingParams(null);
          }}
          stakeAmount={stakingParams.stakeAmount}
        />
      ) : null}
      <ErrorBoundary errorComponent={ErrorStake}>
        {acceptedNotice && stakingParams ? (
          funding ? (
            canFund &&
            connectedAddress &&
            isAddressEqual(connectedAddress, funding.owner) &&
            areEthereumAddressesEqual(contract.address, funding.node.address) &&
            !bannedRewardsAddresses.some(({ address }) =>
              isAddressEqual(address, funding.beneficiary)
            ) ? (
              <StakeFunding
                order={funding}
                onCancel={handleEdit}
                onCredit={async () => {
                  await Promise.all([refreshBalance(), refetch()]);
                }}
              />
            ) : (
              <Button data-testid="button:funding-back" variant="ghost" onClick={handleEdit}>
                {dictionary('funding.back')}
              </Button>
            )
          ) : vestingContract ? (
            <SubmitContributeFundsVesting
              stakingParams={stakingParams}
              setIsSubmitting={setIsSubmitting}
              refetch={refetch}
            />
          ) : (
            <SubmitContributeFunds
              stakingParams={stakingParams}
              setIsSubmitting={setIsSubmitting}
              refetch={refetch}
            />
          )
        ) : null}
      </ErrorBoundary>
    </StakeInfo>
  );
}

function ErrorStake({ error }: ErrorBoxProps) {
  const dict = useTranslations('actionModules.staking.error');
  return <ErrorTab error={error} dict={dict} />;
}
