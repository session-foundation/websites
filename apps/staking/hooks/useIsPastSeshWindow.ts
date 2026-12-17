import {
  STAKING_LANE,
  type StakingToken,
  useNodesPastSeshWindow,
} from '@session/contracts/hooks/StakingTokens';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type {
  ContributionContract,
  ContributionContractNotReady,
} from '@session/staking-api-js/schema';
import { useMemo } from 'react';

/**
 * Whether `contract` is an unfinalized SESH contract that can no longer register its node: filling
 * or activating it refunds every stake instead.
 */
export function useIsPastSeshWindow(
  contract: ContributionContract | ContributionContractNotReady,
  token?: StakingToken
) {
  const isSesh =
    token?.lane === STAKING_LANE.SESH && contract.status !== CONTRIBUTION_CONTRACT_STATUS.Finalized;
  const nodes = useMemo(
    () =>
      isSesh
        ? [
            {
              pubkey: contract.service_node_pubkey,
              beneficiary: contract.contributors[0]?.beneficiary_address,
            },
          ]
        : [],
    [isSesh, contract.service_node_pubkey, contract.contributors]
  );
  return useNodesPastSeshWindow(nodes).size > 0;
}
