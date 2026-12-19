'use client';

import Loading from '@/app/loading';
import { AlreadyRegisteredMultiTab } from '@/app/register/[nodeId]/multi/AlreadyRegisteredMultiTab';
import { AutoActivateTab } from '@/app/register/[nodeId]/multi/AutoActivateTab';
import { OperatorFeeTab } from '@/app/register/[nodeId]/multi/OperatorFeeTab';
import {
  ReserveSlotsInputTab,
  isValidReservedSlot,
} from '@/app/register/[nodeId]/multi/ReserveSlotsInputTab';
import { ReserveSlotsTab } from '@/app/register/[nodeId]/multi/ReserveSlotsTab';
import { RewardsAddressInputMultiTab } from '@/app/register/[nodeId]/multi/RewardsAddressInputMultiTab';
import { RewardsAddressTab } from '@/app/register/[nodeId]/multi/RewardsAddressTab';
import { StakeAmountTab } from '@/app/register/[nodeId]/multi/StakeAmountTab';
import { SubmitMultiTab } from '@/app/register/[nodeId]/multi/SubmitMultiTab';
import { SuccessMultiTab } from '@/app/register/[nodeId]/multi/SuccessMultiTab';
import { AlreadyRegisteredRunningTab } from '@/app/register/[nodeId]/shared/AlreadyRegisteredRunningTab';
import { NoStakingLane } from '@/app/register/[nodeId]/shared/NoStakingLane';
import { RegistrationNotice } from '@/app/register/[nodeId]/shared/RegistrationNotice';
import { type RegistrationStartFormSchema, StartTab } from '@/app/register/[nodeId]/shared/Start';
import { RewardsAddressInputSoloTab } from '@/app/register/[nodeId]/solo/RewardsAddressInputSoloTab';
import { SubmitSoloTab } from '@/app/register/[nodeId]/solo/SubmitSoloTab';
import { SuccessSoloTab } from '@/app/register/[nodeId]/solo/SuccessSoloTab';
import {
  NODE_TYPE,
  REG_MODE,
  REG_TAB,
  isUserSelectableRegistrationMode,
  parseTab,
} from '@/app/register/[nodeId]/types';
import {
  type BannedAddress,
  getEthereumAddressFormFieldSchema,
} from '@/components/Form/EthereumAddressField';
import {
  type GetOperatorFeeFormFieldSchemaArgs,
  getOperatorFeeFormFieldSchema,
} from '@/components/Form/OperatorFeeField';
import {
  type GetStakeAmountFormFieldSchemaArgs,
  getStakeAmountFormFieldSchema,
} from '@/components/Form/StakeAmountField';
import { StakingTokenGate } from '@/components/StakingTokenGate';
import { WizardContent } from '@/components/Wizard';
import { useBannedRewardsAddresses } from '@/hooks/useBannedRewardsAddresses';
import type { ReservedContributorStruct } from '@/hooks/useCreateOpenNodeRegistration';
import { useNetworkTakesNewToken } from '@/hooks/useNetworkTakesNewToken';
import useQueryParams, { type UseQueryParamsReturn } from '@/hooks/useQueryParams';
import {
  PREFERENCE,
  REGISTRATION_LINKS,
  SESSION_NODE,
  allowedVestingRegistrationTabs,
  prefDetails,
} from '@/lib/constants';
import { useDecimalDelimiter } from '@/lib/locale-client';
import { useUser } from '@/providers/user-provider';
import { useVesting } from '@/providers/vesting-provider';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Bls381Registration } from '@session/contracts/hooks/ServiceNodeRewards';
import {
  STAKING_LANE,
  type StakingToken,
  formatTokenBigInt,
  isGrandfatheredAt,
  minimumOperatorStake,
  stakingLanesFor,
  useGrandfathered,
  useStakingTokenBalance,
  useStakingTokens,
} from '@session/contracts/hooks/StakingTokens';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type { ContributionContract, VestingContract } from '@session/staking-api-js/schema';
import { toast } from '@session/ui/lib/toast';
import { useForm } from '@session/ui/ui/form';
import {
  type BLSPublicKey,
  type Ed25519PublicKey,
  type EthereumAddress,
  isEthereumAddress,
} from '@session/util-crypto/keys';
import { bigIntMin, bigIntToString, stringToBigInt } from '@session/util-crypto/maths';
import { areBLSKeysEqual, areEd25519KeysEqual } from '@session/util-crypto/string';
import { safeTrySync } from '@session/util-js/try';
import { useMount } from '@session/util-react/hooks/useMount';
import { useWalletButton } from '@session/wallet/providers/wallet-button-provider';
import { useTranslations } from 'next-intl';
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePreferences } from 'usepref';
import type { Address } from 'viem';
import { z } from 'zod';

type RegistrationContext = UseQueryParamsReturn<REGISTRATION_QUERY_PARAM> & {
  address: EthereumAddress;
  changeTab: (tab: REG_TAB) => void;
  contract: ContributionContract | null;
  dict: ReturnType<typeof useTranslations<`actionModules.registration`>>;
  formMulti: ReturnType<typeof useForm<MultiRegistrationFormSchema>>;
  formSolo: ReturnType<typeof useForm<SoloRegistrationFormSchema>>;
  handleTabBackButtonClick: () => void;
  isError: boolean;
  isSubmitting: boolean;
  isSuccess: boolean;
  mode: REG_MODE;
  nodeType: NODE_TYPE;
  props: RegistrationProps;
  setBackButtonClickCallback: Dispatch<SetStateAction<null | (() => void)>>;
  setContract: (contract: ContributionContract | null) => void;
  /** The operator's contract a multi-contributor registration took over, once it is submitted */
  reusedContract: Address | null;
  setReusedContract: (address: Address | null) => void;
  setIsError: Dispatch<SetStateAction<boolean>>;
  setIsSubmitting: Dispatch<SetStateAction<boolean>>;
  setIsSuccess: Dispatch<SetStateAction<boolean>>;
  setMode: Dispatch<SetStateAction<REG_MODE>>;
  setStartData: (data: z.infer<typeof RegistrationStartFormSchema>) => void;
  tab: REG_TAB;
  tabHistory: Array<REG_TAB>;
  isVestingMode: boolean;
  vestingContract: VestingContract | null;
  acceptedNotice: boolean;
  setAcceptedNotice: Dispatch<SetStateAction<boolean>>;
  /** The tokens this node may stake: the new token, and SESH while it is grandfathered */
  availableLanes: Array<StakingToken>;
  /** The new token the node will stake once the network takes it, while it does not yet */
  awaitedNewToken: StakingToken | undefined;
  /** The contract is paused for its switch to BLS12-381, after which it takes the new token */
  newTokenSwitching: boolean;
  /** The token the registration stakes */
  stakingToken: StakingToken | undefined;
  setLane: (lane: STAKING_LANE) => void;
  isLoadingStakingTokens: boolean;
  /** The staking tokens can't be read: no lane is offered */
  isStakingTokensError: boolean;
  /** Whether, until when (seconds) and with which operator beneficiary the node may stake SESH */
  grandfathered: { beneficiary: EthereumAddress; expiry: bigint } | null;
  /** For a SESH registration of a grandfathered node: the only beneficiary the contract accepts */
  grandfatheredBeneficiary: EthereumAddress | undefined;
};

const RegistrationContext = createContext<RegistrationContext | undefined>(undefined);

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: This is fine, a lot is going on
function RegistrationProvider({
  blsKey,
  blsSignature,
  bls381,
  children,
  ed25519PubKey,
  ed25519Signature,
  preparedAt,
}: RegistrationProps & { children: ReactNode }) {
  const { contractNodes, stakes } = useUser();
  const { activeContract: vestingContract } = useVesting();
  const isVestingMode = !!vestingContract;

  const [backButtonClickCallback, setBackButtonClickCallback] = useState<null | (() => void)>(null);
  const [isError, setIsError] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [tabHistory, setTabHistory] = useState<Array<REG_TAB>>([]);
  const [reusedContract, setReusedContract] = useState<Address | null>(null);
  const [contract, setContract] = useState<ContributionContract | null>(
    stakes.visibleContracts.find(
      ({ pubkey_bls, service_node_pubkey }) =>
        areEd25519KeysEqual(service_node_pubkey, ed25519PubKey) ||
        areBLSKeysEqual(pubkey_bls, blsKey)
    ) ??
      stakes.awaitingOperatorContracts.find(
        ({ pubkey_bls, service_node_pubkey }) =>
          areEd25519KeysEqual(service_node_pubkey, ed25519PubKey) ||
          areBLSKeysEqual(pubkey_bls, blsKey)
      ) ??
      null
  );

  const { connectedAddress } = useUser();
  const { getItem } = usePreferences();
  const { getQueryParams, pushQueryParam, clearQueryParams } = useQueryParams();
  const preferredRegistrationMode = getItem<REG_MODE>(PREFERENCE.PREF_REGISTRATION_MODE);
  const dict = useTranslations('actionModules.registration');
  const dictStakeAmount = useTranslations('actionModules.stakeAmount.validation');
  const dictOperatorFee = useTranslations('actionModules.operatorFee.validation');
  const decimalDelimiter = useDecimalDelimiter();
  const bannedRewardsAddresses = useBannedRewardsAddresses();

  const [acceptedNotice, setAcceptedNotice] = useState<boolean>(
    !!getItem(PREFERENCE.INFO_NOTICE_DONT_SHOW_REGISTER)
  );

  const stakingTokens = useStakingTokens();
  const grandfathered = useGrandfathered(ed25519PubKey);
  const isGrandfathered = isGrandfatheredAt(grandfathered, Math.trunc(Date.now() / 1000));
  const {
    networkTakesNewToken,
    switching: newTokenSwitching,
    status: networkStatus,
  } = useNetworkTakesNewToken();
  const isLoadingStakingTokens =
    stakingTokens.isLoading ||
    (!!stakingTokens.newToken &&
      (grandfathered.status !== 'success' || networkStatus !== 'success'));
  const isStakingTokensError =
    stakingTokens.isError ||
    (!!stakingTokens.newToken && (grandfathered.status === 'error' || networkStatus === 'error'));
  // No lane until every read has answered: SESH alone would otherwise be offered while the new
  // token or the node's grandfathering is still unknown.
  const availableLanes = useMemo(
    () =>
      isLoadingStakingTokens
        ? []
        : stakingLanesFor({
            sesh: stakingTokens.sesh,
            newToken: stakingTokens.newToken,
            isGrandfathered,
            isVesting: isVestingMode,
            networkTakesNewToken: !!networkTakesNewToken,
          }),
    [stakingTokens, isGrandfathered, isVestingMode, isLoadingStakingTokens, networkTakesNewToken]
  );
  const awaitedNewToken =
    !isVestingMode && networkTakesNewToken === false ? stakingTokens.newToken : undefined;
  const [lane, setLane] = useState<STAKING_LANE | null>(null);
  const stakingToken = availableLanes.find((token) => token.lane === lane) ?? availableLanes[0];
  const grandfatheredEntry =
    stakingTokens.newToken && isGrandfathered
      ? { beneficiary: grandfathered.beneficiary as EthereumAddress, expiry: grandfathered.expiry }
      : null;
  const grandfatheredBeneficiary =
    grandfatheredEntry && stakingToken?.lane === STAKING_LANE.SESH
      ? grandfatheredEntry.beneficiary
      : undefined;

  const tokenAmounts = stakingToken ? tokenAmountsFor(stakingToken) : null;
  const { value: tokenBalance } = useStakingTokenBalance(stakingToken);
  const defaultOperatorStake = () =>
    tokenAmounts
      ? bigIntToString(
          tokenBalance
            ? bigIntMin(tokenAmounts.minOperatorStake, tokenBalance)
            : tokenAmounts.minOperatorStake,
          tokenAmounts.decimals,
          decimalDelimiter
        )
      : '';
  const formMultiSchema = getRegistrationMultiFormSchema({
    stakeAmount: tokenAmounts && {
      isOperator: true,
      decimalDelimiter,
      decimals: tokenAmounts.decimals,
      minStake: tokenAmounts.minOperatorStake,
      maxStake: tokenAmounts.fullStake,
      underMinMessage: dictStakeAmount('underMin', {
        min: tokenAmounts.formatNoRounding(tokenAmounts.minOperatorStake),
      }),
      underMinOperatorMessage: dictStakeAmount('underMinOperator', {
        min: tokenAmounts.formatNoRounding(tokenAmounts.minOperatorStake),
      }),
      overMaxMessage: dictStakeAmount('overMax', {
        max: tokenAmounts.formatNoRounding(tokenAmounts.fullStake),
      }),
    },
    operatorFee: {
      minOperatorFee: SESSION_NODE.MIN_OPERATOR_FEE,
      maxOperatorFee: SESSION_NODE.MAX_OPERATOR_FEE,
      incorrectFormatMessage: dictOperatorFee('incorrectFormat'),
      underMinOperatorFeeMessage: dictOperatorFee('underMin', {
        min: SESSION_NODE.MIN_OPERATOR_FEE,
      }),
      overMaxOperatorFeeMessage: dictOperatorFee('overMax', {
        max: SESSION_NODE.MAX_OPERATOR_FEE,
      }),
    },
    bannedAddresses: bannedRewardsAddresses,
  });

  const userPrefMode =
    preferredRegistrationMode && isUserSelectableRegistrationMode(preferredRegistrationMode)
      ? preferredRegistrationMode
      : prefDetails[PREFERENCE.PREF_REGISTRATION_MODE].defaultValue;

  const { queryParamFields, queryParamMode, queryParamNodeType, queryParamStartTab } =
    // biome-ignore lint/correctness/useExhaustiveDependencies lint/complexity/noExcessiveCognitiveComplexity: On mount
    useMemo(() => {
      const queryParams = getQueryParams();

      if (queryParams.size === 0) {
        return {
          queryParamFields: null,
          queryParamMode: null,
          queryParamNodeType: null,
          queryParamStartTab: null,
        };
      }

      const {
        data,
        zod,
        mode: qpMode,
        nodeType: qpNodeType,
      } = parseRegistrationQueryParams(queryParams, formMultiSchema);

      if (zod.error) {
        for (const { message, path } of zod.error.issues) {
          const field = path[0];

          if (!field || typeof field !== 'string' || message === 'Required' || !(field in data)) {
            continue;
          }

          // This is fine, one day typescript will understand object key assertions
          data[field as keyof typeof data] = undefined;

          toast.error(message);
        }
      }

      let isExpress = userPrefMode === REG_MODE.EXPRESS;

      if (qpMode === REG_MODE.EXPRESS) {
        isExpress = true;
      } else if (qpMode === REG_MODE.GUIDED) {
        isExpress = false;
      }

      let queryParamStartTab: REG_TAB | null = null;

      if (isVestingMode) {
        queryParamStartTab = REG_TAB.REWARDS_ADDRESS_INPUT_SOLO;
      } else if (qpNodeType === NODE_TYPE.SOLO) {
        queryParamStartTab = REG_TAB.SUBMIT_SOLO;
      } else if (qpNodeType === NODE_TYPE.MULTI) {
        if (data?.stakeAmount === undefined) {
          queryParamStartTab = REG_TAB.STAKE_AMOUNT;
        } else if (data?.operatorFee === undefined) {
          queryParamStartTab = REG_TAB.OPERATOR_FEE;
        } else if (isExpress) {
          queryParamStartTab = REG_TAB.SUBMIT_MULTI;
        } else if (data?.rewardsAddress === undefined) {
          queryParamStartTab = REG_TAB.REWARDS_ADDRESS;
        } else if (data?.autoActivate === undefined) {
          queryParamStartTab = REG_TAB.AUTO_ACTIVATE;
        } else if (data?.reservedContributors === undefined) {
          queryParamStartTab = REG_TAB.RESERVE_SLOTS;
        } else {
          queryParamStartTab = REG_TAB.SUBMIT_MULTI;
        }
      }

      if (queryParamStartTab !== null && !isVestingMode) {
        setTabHistory([REG_TAB.START]);
      }

      return {
        queryParamFields: data,
        queryParamMode: qpMode,
        queryParamNodeType: qpNodeType,
        queryParamStartTab,
      };
    }, []);

  // An idle contract of the operator's for this node is not a registration: confirming one sets it up
  // again with the terms entered (see useContractReuse).
  const alreadyRegisteredMulti =
    contract !== null && contract.status === CONTRIBUTION_CONTRACT_STATUS.OpenForPublicContrib;

  const [_tab, setTab] = useState<REG_TAB>(
    contractNodes.blsSet.has(blsKey) || contractNodes.ed25519Set.has(ed25519PubKey)
      ? REG_TAB.ALREADY_REGISTERED_RUNNING
      : alreadyRegisteredMulti
        ? REG_TAB.ALREADY_REGISTERED_MULTI
        : (queryParamStartTab ?? REG_TAB.START)
  );

  const tab = useMemo(() => {
    if (!isVestingMode) return _tab;
    // A grandfathered node stakes with the rewards address it had: there is none to ask for.
    if (grandfatheredBeneficiary && _tab !== REG_TAB.SUCCESS_SOLO) return REG_TAB.SUBMIT_SOLO;
    return allowedVestingRegistrationTabs.includes(_tab)
      ? _tab
      : REG_TAB.REWARDS_ADDRESS_INPUT_SOLO;
  }, [_tab, isVestingMode, grandfatheredBeneficiary]);

  const [nodeType, setNodeType] = useState<NODE_TYPE>(
    alreadyRegisteredMulti ? NODE_TYPE.MULTI : (queryParamNodeType ?? NODE_TYPE.SOLO)
  );
  const [mode, setMode] = useState<REG_MODE>(queryParamMode ?? userPrefMode);

  // A grandfathered node's token and locked rewards address are set on the start tab, which a
  // registration reopened from its query params skips.
  const passedStart = useRef(false);
  const lockedRewardsAddress = useRef(false);
  const isGrandfatheredChoicePending = !!grandfatheredEntry && !isVestingMode;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the grandfathering becomes known
  useEffect(() => {
    if (isGrandfatheredChoicePending && !passedStart.current && !TOKENLESS_TABS.includes(_tab)) {
      setTabHistory([]);
      setTab(REG_TAB.START);
    }
  }, [isGrandfatheredChoicePending]);

  // A vesting registration never shows the start tab, which sets this for a wallet.
  useEffect(() => {
    if (isVestingMode && grandfatheredBeneficiary) {
      formSolo.setValue('rewardsAddress', grandfatheredBeneficiary, { shouldValidate: true });
    }
  }, [isVestingMode, grandfatheredBeneficiary]);

  function setStartData(data: z.infer<typeof RegistrationStartFormSchema>) {
    passedStart.current = true;
    if (grandfatheredBeneficiary) {
      formSolo.setValue('rewardsAddress', grandfatheredBeneficiary, { shouldValidate: true });
      formMulti.setValue('rewardsAddress', grandfatheredBeneficiary, { shouldValidate: true });
      lockedRewardsAddress.current = true;
    } else if (lockedRewardsAddress.current && connectedAddress) {
      // The other lane was looked at first: its locked address must not carry over.
      const own = queryParamFields?.rewardsAddress ?? connectedAddress;
      formSolo.setValue('rewardsAddress', own, { shouldValidate: true });
      formMulti.setValue('rewardsAddress', own, { shouldValidate: true });
      lockedRewardsAddress.current = false;
    }
    if (data.nodeType === NODE_TYPE.MULTI && queryParamFields?.stakeAmount === undefined) {
      formMulti.setValue('stakeAmount', defaultOperatorStake());
    }
    setMode(data.mode);
    pushQueryParam(REGISTRATION_QUERY_PARAM.MODE, data.mode);

    setNodeType(data.nodeType);
    pushQueryParam(REGISTRATION_QUERY_PARAM.IS_MULTI, data.nodeType === NODE_TYPE.MULTI);

    if (data.nodeType === NODE_TYPE.SOLO) {
      changeTab(isVestingMode ? REG_TAB.REWARDS_ADDRESS_INPUT_SOLO : REG_TAB.SUBMIT_SOLO);
    } else {
      changeTab(REG_TAB.STAKE_AMOUNT);
    }
  }

  const changeTab = (targetTab: REG_TAB) => {
    setTabHistory((prev) => [...prev, tab]);
    setTab(targetTab);
    setBackButtonClickCallback(null);
  };

  const handleTabBackButtonClick = () => {
    if (backButtonClickCallback) {
      backButtonClickCallback();
    }
    setTab(tabHistory.at(-1) ?? REG_TAB.START);
    setTabHistory((prev) => prev.slice(0, -1));
    setBackButtonClickCallback(null);
  };

  if (!connectedAddress) throw new Error('Address is required to create a registration');

  const formSolo = useForm<SoloRegistrationFormSchema>({
    resolver: zodResolver(getRegistrationSoloFormSchema({ bannedRewardsAddresses })),
    defaultValues: {
      rewardsAddress: queryParamFields?.rewardsAddress ?? connectedAddress,
    },
    reValidateMode: 'onChange',
    mode: 'onChange',
  });

  // The form outlives its first render, its schema doesn't: the stake amount's bounds and decimals
  // follow the token chosen at the start.
  const formMultiSchemaRef = useRef(formMultiSchema);
  formMultiSchemaRef.current = formMultiSchema;
  const formMulti = useForm<MultiRegistrationFormSchema>({
    resolver: (values, context, options) =>
      zodResolver(formMultiSchemaRef.current)(values, context, options),
    defaultValues: {
      rewardsAddress: queryParamFields?.rewardsAddress ?? connectedAddress,
      stakeAmount: queryParamFields?.stakeAmount ?? defaultOperatorStake(),
      autoActivate: queryParamFields?.autoActivate ?? true,
      operatorFee: queryParamFields?.operatorFee ?? '',
      reservedContributors: queryParamFields?.reservedContributors ?? [],
    },
    reValidateMode: 'onChange',
    mode: 'onChange',
  });

  // A registration opened past the start tab learns its token after the form is made.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the token becomes known
  useEffect(() => {
    if (tokenAmounts && !formMulti.getValues('stakeAmount')) {
      formMulti.setValue('stakeAmount', defaultOperatorStake());
    }
  }, [stakingToken]);

  return (
    <RegistrationContext.Provider
      value={{
        address: connectedAddress,
        changeTab,
        contract,
        dict,
        formMulti,
        formSolo,
        handleTabBackButtonClick,
        isError,
        isSubmitting,
        isSuccess,
        mode,
        nodeType,
        props: {
          blsKey,
          ed25519PubKey,
          blsSignature,
          ed25519Signature,
          bls381,
          preparedAt,
        },
        setBackButtonClickCallback,
        setContract,
        reusedContract,
        setReusedContract,
        setIsError,
        setIsSubmitting,
        setIsSuccess,
        setMode,
        setStartData,
        tab,
        tabHistory,
        getQueryParams,
        pushQueryParam,
        clearQueryParams,
        isVestingMode,
        vestingContract,
        acceptedNotice,
        setAcceptedNotice,
        availableLanes,
        awaitedNewToken,
        newTokenSwitching,
        stakingToken,
        setLane,
        isLoadingStakingTokens,
        isStakingTokensError,
        grandfathered: grandfatheredEntry,
        grandfatheredBeneficiary,
      }}
    >
      {children}
    </RegistrationContext.Provider>
  );
}

export function useRegistrationWizard() {
  const context = useContext(RegistrationContext);

  if (context === undefined) {
    throw new Error('useRegistrationWizard must be used within RegistrationProvider');
  }

  return context;
}

export function useTabDictionary(tab: REG_TAB) {
  const tabName = parseTab(tab);
  return useTranslations(`actionModules.registration.${tabName}`);
}

/** Tabs shown before a token is chosen, or that need none. Every other tab is behind a gate. */
const TOKENLESS_TABS = [
  REG_TAB.START,
  REG_TAB.ALREADY_REGISTERED_RUNNING,
  REG_TAB.ALREADY_REGISTERED_MULTI,
];

function getTab(tab: REG_TAB) {
  switch (tab) {
    case REG_TAB.START:
      return <StartTab />;

    /**
     * Solo Registration tabs
     */
    case REG_TAB.REWARDS_ADDRESS_INPUT_SOLO:
      return <RewardsAddressInputSoloTab />;
    case REG_TAB.SUBMIT_SOLO:
      return <SubmitSoloTab />;
    case REG_TAB.SUCCESS_SOLO:
      return <SuccessSoloTab />;

    /**
     * Multi Registration tabs
     */
    case REG_TAB.STAKE_AMOUNT:
      return <StakeAmountTab />;
    case REG_TAB.OPERATOR_FEE:
      return <OperatorFeeTab />;
    case REG_TAB.REWARDS_ADDRESS:
      return <RewardsAddressTab />;
    case REG_TAB.REWARDS_ADDRESS_INPUT_MULTI:
      return <RewardsAddressInputMultiTab />;
    case REG_TAB.RESERVE_SLOTS:
      return <ReserveSlotsTab />;
    case REG_TAB.RESERVE_SLOTS_INPUT:
      return <ReserveSlotsInputTab />;
    case REG_TAB.AUTO_ACTIVATE:
      return <AutoActivateTab />;
    case REG_TAB.SUBMIT_MULTI:
      return <SubmitMultiTab />;
    case REG_TAB.SUCCESS_MULTI:
      return <SuccessMultiTab />;

    /**
     * Already Registered tabs
     */
    case REG_TAB.ALREADY_REGISTERED_RUNNING:
      return <AlreadyRegisteredRunningTab />;
    case REG_TAB.ALREADY_REGISTERED_MULTI:
      return <AlreadyRegisteredMultiTab />;

    default:
      throw new Error(`Unknown tab: ${tab}`);
  }
}

type RegistrationProps = {
  ed25519PubKey: Ed25519PublicKey;
  ed25519Signature: string;
  blsKey: BLSPublicKey;
  blsSignature: string;
  /** Absent from a registration made by an oxend from before its BLS12-381 release */
  bls381?: Bls381Registration;
  preparedAt: Date;
};

export const getRegistrationSoloFormSchema = ({
  bannedRewardsAddresses,
}: { bannedRewardsAddresses?: Array<BannedAddress> } = {}) =>
  z.object({
    rewardsAddress: getEthereumAddressFormFieldSchema({
      required: true,
      bannedAddresses: bannedRewardsAddresses,
    }),
  });

type GetMultiRegistrationFormSchemaArgs = {
  /** Null while the token, and so the amount's bounds and decimals, are not known */
  stakeAmount: GetStakeAmountFormFieldSchemaArgs | null;
  operatorFee: GetOperatorFeeFormFieldSchemaArgs;
  bannedAddresses: Array<BannedAddress>;
};

/** The amounts a registration in `token` works with. */
export function tokenAmountsFor(token: StakingToken) {
  return {
    decimals: token.decimals,
    fullStake: token.requirement,
    minOperatorStake: minimumOperatorStake(token),
    formatNoRounding: (amount: bigint) => formatTokenBigInt(amount, token, token.decimals),
  };
}

export const getRegistrationMultiFormSchema = ({
  stakeAmount,
  operatorFee,
  bannedAddresses,
}: GetMultiRegistrationFormSchemaArgs) =>
  z.object({
    autoActivate: z.boolean().default(true),
    rewardsAddress: getEthereumAddressFormFieldSchema({ required: true, bannedAddresses }),
    stakeAmount: stakeAmount ? getStakeAmountFormFieldSchema(stakeAmount) : z.string(),
    operatorFee: getOperatorFeeFormFieldSchema(operatorFee),
    reservedContributors: z.array(
      z.object({
        addr: z.custom<EthereumAddress>((value) => isEthereumAddress(value)),
        amount: z.bigint(),
      })
    ),
  });

export type SoloRegistrationFormSchema = z.infer<ReturnType<typeof getRegistrationSoloFormSchema>>;
export type MultiRegistrationFormSchema = z.infer<
  ReturnType<typeof getRegistrationMultiFormSchema>
>;

export function Registration({
  blsKey,
  ed25519PubKey,
  blsSignature,
  ed25519Signature,
  bls381,
  preparedAt,
}: RegistrationProps) {
  const { isLoading } = useVesting();
  return isLoading ? (
    <Loading />
  ) : (
    <RegistrationProvider
      blsKey={blsKey}
      ed25519PubKey={ed25519PubKey}
      blsSignature={blsSignature}
      ed25519Signature={ed25519Signature}
      bls381={bls381}
      preparedAt={preparedAt}
    >
      <RegistrationWizard />
    </RegistrationProvider>
  );
}

export function RegistrationWizard() {
  const {
    handleTabBackButtonClick,
    isSubmitting,
    isSuccess,
    nodeType,
    tab,
    tabHistory,
    formMulti,
    acceptedNotice,
    stakingToken,
    availableLanes,
    awaitedNewToken,
    isLoadingStakingTokens,
    isStakingTokensError,
  } = useRegistrationWizard();
  // No token for a vesting contract, which holds SESH, when this node may not stake it; nor for any node
  // that is not grandfathered while the network does not take the new token yet.
  const noLane =
    !TOKENLESS_TABS.includes(tab) &&
    !isLoadingStakingTokens &&
    !isStakingTokensError &&
    availableLanes.length === 0;

  const { setIsBalanceVisible } = useWalletButton();

  const sharedDict = useTranslations('actionModules.registration.shared');
  const dict = useTabDictionary(tab);

  const decimalDelimiter = useDecimalDelimiter();
  const watchedStakeAmount = formMulti.watch('stakeAmount');
  const wizardTokenAmounts = stakingToken ? tokenAmountsFor(stakingToken) : null;
  const remainingStake = wizardTokenAmounts?.formatNoRounding(
    wizardTokenAmounts.fullStake -
      stringToBigInt(watchedStakeAmount, wizardTokenAmounts.decimals, decimalDelimiter)
  );
  // A tab's text quotes amounts in its token, so it waits for the token like the tab does.
  const showSectionText = !!stakingToken || TOKENLESS_TABS.includes(tab);

  const titleKey =
    tab === REG_TAB.START || tab === REG_TAB.ALREADY_REGISTERED_RUNNING
      ? 'registerANewNode'
      : nodeType === NODE_TYPE.SOLO
        ? 'singleContributorNode'
        : 'multiContributorNode';

  const title = sharedDict.has(titleKey) ? sharedDict(titleKey) : null;

  const sectionTitle = dict.has('title') ? dict('title') : null;
  const tokenAmounts = stakingToken
    ? {
        minStakeSolo: formatTokenBigInt(stakingToken.requirement, stakingToken, 0),
        minStakeMulti: formatTokenBigInt(minimumOperatorStake(stakingToken), stakingToken, 0),
      }
    : {};
  const sectionDescription =
    showSectionText && dict.has('description')
      ? dict.rich('description', { remainingStake, ...tokenAmounts })
      : null;
  const sectionDescription2 =
    showSectionText && dict.has('description2') ? dict.rich('description2', tokenAmounts) : null;

  useMount(() => {
    setIsBalanceVisible(true);
    return () => setIsBalanceVisible(false);
  });

  return acceptedNotice ? (
    <WizardContent
      title={title}
      section={
        noLane
          ? undefined
          : {
              title: sectionTitle,
              description: sectionDescription,
              description2: sectionDescription2,
              href: REGISTRATION_LINKS[tab],
            }
      }
      backButton={{
        text: sharedDict('buttonBack.text'),
        aria: sharedDict('buttonBack.aria'),
        dataTestId: ButtonDataTestId.Registration_Back_Button,
        onClick: handleTabBackButtonClick,
        disabled: isSubmitting || isSuccess,
        hide:
          tabHistory.length === 0 || tab === REG_TAB.SUCCESS_SOLO || tab === REG_TAB.SUCCESS_MULTI,
      }}
    >
      {TOKENLESS_TABS.includes(tab) ? (
        getTab(tab)
      ) : noLane ? (
        <NoStakingLane awaitedNewToken={awaitedNewToken} />
      ) : (
        <StakingTokenGate token={stakingToken} isError={isStakingTokensError}>
          {getTab(tab)}
        </StakingTokenGate>
      )}
    </WizardContent>
  ) : (
    <WizardContent title={title}>
      <RegistrationNotice />
    </WizardContent>
  );
}

export enum REGISTRATION_QUERY_PARAM {
  OPERATOR_FEE = 'operatorFee',
  AUTO_ACTIVATE = 'autoActivate',
  REWARDS_ADDRESS = 'rewardsAddress',
  STAKE_AMOUNT = 'stakeAmount',
  RESERVED_CONTRIBUTORS = 'reservedContributors',
  IS_MULTI = 'isMulti',
  MODE = 'mode',
}

function parseRegistrationQueryParams(
  params: URLSearchParams,
  schema: ReturnType<typeof getRegistrationMultiFormSchema>
) {
  const modeRaw = params.get(REGISTRATION_QUERY_PARAM.MODE);
  const mode = modeRaw && isUserSelectableRegistrationMode(modeRaw) ? modeRaw : undefined;

  const isMulti = params.get(REGISTRATION_QUERY_PARAM.IS_MULTI);
  const nodeType = isMulti ? (isMulti === 'false' ? NODE_TYPE.SOLO : NODE_TYPE.MULTI) : undefined;

  const autoActivateRaw = params.get(REGISTRATION_QUERY_PARAM.AUTO_ACTIVATE);
  const autoActivate = autoActivateRaw ? autoActivateRaw === 'false' : undefined;

  const reservedContributorsRaw = params.get(REGISTRATION_QUERY_PARAM.RESERVED_CONTRIBUTORS);
  const [parseErr, reservedContributorsParsed] = reservedContributorsRaw
    ? safeTrySync(() => JSON.parse(reservedContributorsRaw))
    : [null, null];

  if (parseErr) {
    console.error(parseErr);
  }

  let reservedContributors: Array<ReservedContributorStruct> | undefined;

  if (Array.isArray(reservedContributorsParsed)) {
    const res = reservedContributorsParsed
      .map((slot) => {
        const [err, amount] = safeTrySync(() => BigInt(slot.amount));

        if (err) {
          console.error(err);
          return null;
        }

        return { addr: slot.addr, amount };
      })
      .filter((v) => v !== null);

    // Only their shape: the amounts' bounds depend on the token, checked on submit.
    if (res.every(isValidReservedSlot)) {
      reservedContributors = res;
    }
  }

  const data = {
    autoActivate,
    operatorFee: params.get(REGISTRATION_QUERY_PARAM.OPERATOR_FEE) ?? undefined,
    reservedContributors,
    rewardsAddress: params.get(REGISTRATION_QUERY_PARAM.REWARDS_ADDRESS) ?? undefined,
    stakeAmount: params.get(REGISTRATION_QUERY_PARAM.STAKE_AMOUNT) ?? undefined,
  };
  const zod = schema.safeParse(data);

  return { data, zod, mode, nodeType };
}
