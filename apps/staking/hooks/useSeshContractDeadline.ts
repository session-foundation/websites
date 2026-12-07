import {
  GRANDFATHERED_STAKED,
  STAKING_LANE,
  type StakingToken,
  useGrandfathered,
  useStakingTokens,
} from '@session/contracts/hooks/StakingTokens';
import type { ContributionContract } from '@session/staking-api-js/schema';
import { useMemo } from 'react';

/**
 * When a SESH contract has to fill by: the end of its node's window to stake SESH. A stake that fills
 * it later is refunded with every other. Null for a contract in the new token, before the upgrade,
 * or once the window is over or names another operator beneficiary.
 */
export function useSeshContractDeadline(contract: ContributionContract, token?: StakingToken) {
  const { newToken } = useStakingTokens();
  const isSesh = !!newToken && token?.lane === STAKING_LANE.SESH;
  const { beneficiary, expiry } = useGrandfathered(contract.service_node_pubkey, {
    enabled: isSesh,
  });
  const operatorBeneficiary = contract.contributors[0]?.beneficiary_address;
  return useMemo(() => {
    if (!isSesh || expiry === undefined || expiry === GRANDFATHERED_STAKED || !beneficiary)
      return null;
    if (operatorBeneficiary && beneficiary.toLowerCase() !== operatorBeneficiary.toLowerCase())
      return null;
    const deadline = new Date(Number(expiry) * 1000);
    return deadline.getTime() > Date.now() ? deadline : null;
  }, [isSesh, expiry, beneficiary, operatorBeneficiary]);
}
