import { useBls381Active } from '@session/contracts/hooks/ServiceNodeRewards';
import { useContractReadQuery } from '@session/contracts/hooks/useContractReadQuery';
import { useStakingChainId } from '@session/contracts/hooks/useStakingChainId';

/**
 * Whether the network takes stakes in the new token yet: only once the rewards contract has switched
 * to BLS12-381, as a new token stake needs a node's BLS12-381 key. Undefined until the contract has
 * answered. `switching` is true while the contract is paused before the switch.
 */
export function useNetworkTakesNewToken() {
  const stakingChainId = useStakingChainId();
  const { bls381Active, status } = useBls381Active();
  const { data: paused } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'paused',
    chainIdOverride: stakingChainId,
  });
  return {
    networkTakesNewToken: bls381Active,
    switching: bls381Active === false && paused === true,
    status,
  };
}
