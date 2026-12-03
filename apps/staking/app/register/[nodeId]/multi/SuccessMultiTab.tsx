import { useRegistrationWizard } from '@/app/register/[nodeId]/Registration';
import { getNonFinalizedLatestDeployedContributorContract } from '@/app/register/[nodeId]/multi/SubmitMultiTab';
import { StakedContractCard } from '@/components/StakedNode/StakedContractCard';
import { useGatedToken } from '@/components/StakingTokenGate';
import { WizardSectionDescription, WizardSectionTitle } from '@/components/Wizard';
import { BACKEND } from '@/lib/constants';
import { useDecimalDelimiter } from '@/lib/locale-client';
import { getContributionContract } from '@/lib/queries/getContributionContract';
import { getContributionContractBySnKey } from '@/lib/queries/getContributionContractBySnKey';
import { useStakingBackendQueryWithParams } from '@/lib/staking-api-client';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import {
  type ContributionContract,
  type ContributionContractContributor,
  type ContributionContractNotReady,
  contributionContractSchema,
} from '@session/staking-api-js/schema';
import { Loading } from '@session/ui/components/loading';
import { PartyPopperIcon } from '@session/ui/icons/PartyPopperIcon';
import { Button } from '@session/ui/ui/button';
import type { Ed25519PublicKey, EthereumAddress } from '@session/util-crypto/keys';
import { stringToBigInt } from '@session/util-crypto/maths';
import { areEd25519KeysEqual } from '@session/util-crypto/string';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useMemo } from 'react';

/** A reused contract, once the backend has seen its reset and this node's keys on it. */
function reusedContractForNode(
  nodePubKey: Ed25519PublicKey,
  data?: { contract: ContributionContractNotReady | null }
) {
  const reused = data?.contract;
  return reused &&
    reused.status !== CONTRIBUTION_CONTRACT_STATUS.Finalized &&
    areEd25519KeysEqual(reused.service_node_pubkey, nodePubKey) &&
    contributionContractSchema.safeParse(reused).success
    ? (reused as ContributionContract)
    : null;
}

export function SuccessMultiTab() {
  const { contract, reusedContract, props, formMulti, address } = useRegistrationWizard();
  const stakingToken = useGatedToken();
  const decimalDelimiter = useDecimalDelimiter();

  const dict = useTranslations('actionModules.registration.successMulti');
  const dictShared = useTranslations('actionModules.registration.shared');

  const { data } = useStakingBackendQueryWithParams(
    getContributionContractBySnKey,
    {
      nodePubKey: props.ed25519PubKey,
    },
    {
      enabled: !reusedContract,
      refetchInterval: (query) =>
        getNonFinalizedLatestDeployedContributorContract(query.state.data, address)
          ? false
          : BACKEND.MULTI_REGISTRATION_SN_POLL_INTERVAL_MS,
      gcTime: Number.POSITIVE_INFINITY,
      staleTime: Number.POSITIVE_INFINITY,
      refetchIntervalInBackground: true,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
    }
  );

  const { data: reusedData } = useStakingBackendQueryWithParams(
    getContributionContract,
    { address: reusedContract ?? '' },
    {
      enabled: !!reusedContract,
      refetchInterval: (query) =>
        reusedContractForNode(props.ed25519PubKey, query.state.data)
          ? false
          : BACKEND.MULTI_REGISTRATION_SN_POLL_INTERVAL_MS,
      refetchIntervalInBackground: true,
      refetchOnWindowFocus: false,
    }
  );

  const amount = formMulti.watch('stakeAmount');
  const beneficiary = formMulti.watch('rewardsAddress');

  const deployedContract = useMemo(() => {
    let contractDetails: ContributionContractNotReady | null = null;
    if (contract) {
      contractDetails = { ...contract };
    } else {
      const fetchedContract = reusedContract
        ? reusedContractForNode(props.ed25519PubKey, reusedData)
        : getNonFinalizedLatestDeployedContributorContract(data, address);
      if (fetchedContract) {
        contractDetails = { ...fetchedContract };
      }
    }

    if (!contractDetails) return null;

    /**
     * To get a success state the contract has been contributed to by the operator. If the status
     * is `WaitForOperatorContrib` here that just means the contract details havent been
     * witnessed by the backend yet. We can do an optimistic update here to set the status to
     * `OpenForPublicContrib` and set the `contributed` array to the current address and stake
     * amount.
     */
    if (contractDetails.status === CONTRIBUTION_CONTRACT_STATUS.WaitForOperatorContrib) {
      contractDetails.status = CONTRIBUTION_CONTRACT_STATUS.OpenForPublicContrib;
      contractDetails.contributors = [
        {
          address,
          amount: stringToBigInt(amount, stakingToken.decimals, decimalDelimiter),
          beneficiary_address: beneficiary as EthereumAddress,
          reserved: 0n,
        },
      ] satisfies Array<ContributionContractContributor>;
    }

    return contractDetails;
  }, [
    contract,
    data,
    reusedContract,
    reusedData,
    props.ed25519PubKey,
    address,
    beneficiary,
    amount,
    stakingToken,
    decimalDelimiter,
  ]);

  return (
    <div className="flex w-full flex-col items-center gap-6">
      <PartyPopperIcon className="h-40 w-40" />
      <div className="flex flex-col items-center gap-2">
        <WizardSectionTitle title={dict('specialTitle')} />
        <WizardSectionDescription description={dict('specialDescription')} />
      </div>
      {deployedContract ? (
        <StakedContractCard
          className="text-start"
          toggleId={deployedContract.address}
          contract={deployedContract}
          hideButton
        />
      ) : (
        // TODO: replace loading indicator with skeleton -- the user should never see the loading state, but its here just in case
        <Loading />
      )}
      <Link href="/mystakes" className="w-full">
        <Button
          aria-label={dictShared('buttonViewMyStakes.aria')}
          data-testid={ButtonDataTestId.Registration_Success_Multi_View_My_Stakes}
          rounded="md"
          className="w-full"
        >
          {dictShared('buttonViewMyStakes.text')}
        </Button>
      </Link>
    </div>
  );
}
