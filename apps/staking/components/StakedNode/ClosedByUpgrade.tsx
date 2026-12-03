'use client';

import { ButtonDataTestId } from '@/testing/data-test-ids';
import { useContractsFromBeforeUpgrade } from '@session/contracts/hooks/StakingTokens';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import { Button } from '@session/ui/ui/button';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useMemo } from 'react';
import type { Address } from 'viem';

/**
 * Whether a contract was left open by the upgrade: deployed before it and not finalized, so it can
 * never register its node.
 */
export function useIsClosedByUpgrade(contract: { address?: Address; status: number }) {
  const addresses = useMemo(() => (contract.address ? [contract.address] : []), [contract.address]);
  const fromBefore = useContractsFromBeforeUpgrade(addresses);
  return (
    !!contract.address &&
    contract.status !== CONTRIBUTION_CONTRACT_STATUS.Finalized &&
    fromBefore.has(contract.address.toLowerCase())
  );
}

/** What to do with a contract closed by the upgrade: withdraw from it, or, as its operator, refund everyone. */
export function ClosedByUpgradeAction({
  contract,
  isOperator,
}: { contract: { address?: string }; isOperator: boolean }) {
  const dictionary = useTranslations('nodeCard.closedByUpgrade');
  return (
    <span className="flex flex-col items-start gap-2">
      <span className="text-sm text-warning">
        {dictionary(isOperator ? 'operator' : 'contributor')}
      </span>
      <Link href={`/stake/${contract.address}`}>
        <Button
          variant="outline"
          rounded="md"
          size="sm"
          data-testid={ButtonDataTestId.Closed_By_Upgrade_Action}
        >
          {dictionary(isOperator ? 'refund' : 'withdraw')}
        </Button>
      </Link>
    </span>
  );
}
