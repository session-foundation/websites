import { NEW_TOKEN_HARD_FORK } from '@/lib/constants';
import { getHardForkInfo } from '@/lib/queries/getHardForkInfo';
import { useStakingBackendQuery } from '@/lib/staking-api-client';

// TODO(bls381-ui): HF23 now comes before the upgrade and FOLD is stakable only once `useBls381Active` is true; gate on that (and say so while paused) instead of the hard fork?
/**
 * Whether the network takes stakes in the new token yet. The rewards contract can have the token before
 * the network's hard fork, and the network ignores a stake made in between, for good. Undefined until
 * the backend has answered.
 */
export function useNetworkTakesNewToken() {
  const { data, status } = useStakingBackendQuery(getHardForkInfo, { enabled: true });
  return {
    networkTakesNewToken: data ? data.network.hard_fork >= NEW_TOKEN_HARD_FORK : undefined,
    status,
  };
}
