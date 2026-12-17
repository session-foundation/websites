import { ErrorTab } from '@/app/register/[nodeId]/shared/ErrorTab';
import { ManageStakeContribution } from '@/app/stake/[address]/ManageStakeContribution';
import { OperatorRemoveStake } from '@/app/stake/[address]/OperatorRemoveStake';
import { StakeInfo, type StakeInfoProps } from '@/app/stake/[address]/StakeInfo';
import { StakerRemoveStake } from '@/app/stake/[address]/StakerRemoveStake';
import type { ErrorBoxProps } from '@/components/Error/ErrorBox';
import { useIsClosedByUpgrade } from '@/components/StakedNode/ClosedByUpgrade';
import { useGatedToken } from '@/components/StakingTokenGate';
import { useIsPastSeshWindow } from '@/hooks/useIsPastSeshWindow';
import { useUser } from '@/providers/user-provider';
import { useVesting } from '@/providers/vesting-provider';
import { SpecialDataTestId } from '@/testing/data-test-ids';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';
import { useTranslations } from 'next-intl';
import { ErrorBoundary } from 'next/dist/client/components/error-boundary';
import { useCallback, useMemo, useRef, useState } from 'react';

enum EditableStakeGroup {
  Contribution = 'contribution',
  AutoActivate = 'autoActivate',
  OperatorFee = 'operatorFee',
}

export function ManageStake({
  contract,
  refetch,
}: { contract: ContributionContract; refetch: () => void }) {
  const [editableStakeGroup, setEditableStakeGroup] = useState<EditableStakeGroup | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const { activeAddress } = useUser();
  const { isLoading } = useVesting();

  const dictionary = useTranslations('actionModules.staking');

  const isOperator = useMemo(
    () => areEthereumAddressesEqual(contract.operator_address, activeAddress),
    [activeAddress, contract.operator_address]
  );
  const isFinalized = contract.status === CONTRIBUTION_CONTRACT_STATUS.Finalized;
  const token = useGatedToken();
  // A contract the upgrade closed is past any window too, and has its own notice and confirmation.
  const closedByUpgrade = useIsClosedByUpgrade(contract);
  const pastSeshWindow = useIsPastSeshWindow(contract, token) && !closedByUpgrade;
  const closedDictionary = useTranslations('nodeCard.closedByUpgrade');

  const haveOtherContributorsContributed = contract.contributors.length > 1;

  const containerRef = useRef<HTMLDivElement>(null);
  const stakeAmountRef = useRef<HTMLInputElement>(null);
  const rewardsAddressRef = useRef<HTMLInputElement>(null);

  const editField = useCallback((field: EditableStakeGroup, postScrollCallback?: () => void) => {
    setEditableStakeGroup(field);
    setTimeout(() => {
      containerRef.current?.scrollIntoView({ block: 'end', inline: 'end', behavior: 'smooth' });
      postScrollCallback?.();
    }, 25);
  }, []);

  const editableFields = useMemo(() => {
    const fields: StakeInfoProps['editableFields'] = {};

    fields.stakeAmount = pastSeshWindow
      ? {
          disabled: true,
          disabledTooltipContent: dictionary('disabledReason.seshWindowEnded', {
            symbol: token.symbol,
          }),
        }
      : !isFinalized
        ? {
            editOnClick: () =>
              editField(EditableStakeGroup.Contribution, () => stakeAmountRef.current?.focus()),
          }
        : {
            disabled: true,
            disabledTooltipContent: dictionary('disabledReason.alreadyFinalized'),
          };

    fields.rewardsAddress = !isFinalized
      ? {
          editOnClick: () =>
            editField(EditableStakeGroup.Contribution, () => rewardsAddressRef.current?.focus()),
        }
      : {
          disabled: true,
          disabledTooltipContent: dictionary('disabledReason.alreadyFinalized'),
        };

    if (isOperator) {
      fields.operatorFee = !haveOtherContributorsContributed
        ? {
            editOnClick: () => editField(EditableStakeGroup.OperatorFee),
          }
        : {
            disabled: true,
            disabledTooltipContent: dictionary('disabledReason.alreadyContributedOperatorFee'),
          };

      fields.autoActivate = !isFinalized
        ? {
            editOnClick: () => editField(EditableStakeGroup.AutoActivate),
          }
        : {
            disabled: true,
            disabledTooltipContent: dictionary('disabledReason.alreadyFinalized'),
          };
    }

    return fields;
  }, [
    isFinalized,
    haveOtherContributorsContributed,
    isOperator,
    dictionary,
    editField,
    pastSeshWindow,
    token.symbol,
  ]);

  return (
    <StakeInfo
      contract={contract}
      isSubmitting={isSubmitting}
      editableFields={editableFields}
      ref={containerRef}
    >
      {pastSeshWindow ? (
        <div
          className="rounded-lg border border-warning bg-warning/10 px-3 py-2 text-sm"
          data-testid={SpecialDataTestId.Sesh_Window_Ended_Manage_Stake}
        >
          {closedDictionary(isOperator ? 'seshWindowEndedOperator' : 'seshWindowEndedContributor', {
            symbol: token.symbol,
          })}
        </div>
      ) : null}
      <ErrorBoundary errorComponent={ErrorStake}>
        {/** There is a race condition if we don't make sure vesting contracts have loaded
         before mounting the component */}
        {editableStakeGroup === EditableStakeGroup.Contribution && !isLoading ? (
          <ManageStakeContribution
            contract={contract}
            isSubmitting={isSubmitting}
            setIsSubmitting={setIsSubmitting}
            refetch={refetch}
            stakeAmountRef={stakeAmountRef}
            rewardsAddressRef={rewardsAddressRef}
          />
        ) : null}
        {!isLoading ? (
          isOperator ? (
            <OperatorRemoveStake
              contract={contract}
              explained={pastSeshWindow}
              setIsSubmitting={setIsSubmitting}
              refetch={refetch}
            />
          ) : (
            <StakerRemoveStake
              contract={contract}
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
