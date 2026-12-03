'use client';

import { type ReactNode, createContext, useContext } from 'react';
import { arbitrum } from 'viem/chains';
import type { ChainId } from '../constants';

const StakingChainContext = createContext<ChainId>(arbitrum.id);

/** Sets the L2 the staking contracts are read on. Without it, hooks read Arbitrum One. */
export function StakingChainProvider({
  chainId,
  children,
}: {
  chainId: ChainId;
  children: ReactNode;
}) {
  return <StakingChainContext.Provider value={chainId}>{children}</StakingChainContext.Provider>;
}

/**
 * The L2 the staking contracts are read on. It is the app's, never the wallet's: a wallet can sit
 * on a chain the app has no transport for.
 */
export function useStakingChainId(): ChainId {
  return useContext(StakingChainContext);
}
