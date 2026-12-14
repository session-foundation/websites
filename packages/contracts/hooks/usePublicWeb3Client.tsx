import { useWallet } from '@session/wallet/hooks/useWallet';
import { useMemo } from 'react';
import { publicActions } from 'viem';

/**
 * The connected chain's client, on the RPC the portal is configured with. From the wallet's own config:
 * this package's copy of wagmi has no provider of its own above it.
 */
export function usePublicWeb3Client() {
  const { chain, config } = useWallet();
  return useMemo(
    () => (chain ? config.getClient({ chainId: chain.id }).extend(publicActions) : null),
    [chain, config]
  );
}
