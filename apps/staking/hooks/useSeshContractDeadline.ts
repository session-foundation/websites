import {
  GRANDFATHERED_STAKED,
  STAKING_LANE,
  type StakingToken,
  seshContractRegistrableAt,
  useGrandfatheredEntries,
  useStakingTokens,
} from '@session/contracts/hooks/StakingTokens';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { useMemo } from 'react';

/**
 * When a SESH contract has to register its node by: the end of the node's window to stake SESH.
 * Finalized later, it refunds every stake. Null for a contract in the new token, before the upgrade,
 * or once it can no longer register its node.
 */
export function useSeshContractDeadline(contract: ContributionContract, token?: StakingToken) {
  const { newToken } = useStakingTokens();
  const isSesh = !!newToken && token?.lane === STAKING_LANE.SESH;
  const [entry] = useGrandfatheredEntries([contract.service_node_pubkey], { enabled: isSesh });
  const { beneficiary, expiry } = entry ?? {};
  const operatorBeneficiary = contract.contributors[0]?.beneficiary_address;
  return useMemo(() => {
    if (!isSesh || expiry === undefined || expiry === GRANDFATHERED_STAKED) return null;
    const now = Math.trunc(Date.now() / 1000);
    if (!seshContractRegistrableAt({ beneficiary, expiry }, operatorBeneficiary, now)) return null;
    return new Date(Number(expiry) * 1000);
  }, [isSesh, beneficiary, expiry, operatorBeneficiary]);
}
