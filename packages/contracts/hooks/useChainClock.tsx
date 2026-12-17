'use client';

import { useWallet } from '@session/wallet/hooks/useWallet';
import { useQuery } from '@tanstack/react-query';
import { getBlock } from 'wagmi/actions';
import { useStakingChainId } from './useStakingChainId';

/**
 * How far the staking chain's clock is ahead of this computer's, in seconds, from the latest block. The
 * contracts' time rules run on the chain's clock, which a computer with a wrong clock, or a devnet that
 * skipped time, does not match. The latest block is a lower bound of the chain's time: where blocks are
 * only mined for transactions, the offset can come out short. Zero, this computer's clock, if the block
 * can't be read.
 */
export function useChainClockOffset({ enabled }: { enabled?: boolean } = {}) {
  const chainId = useStakingChainId();
  const { config } = useWallet();
  const { data, isError } = useQuery({
    queryKey: ['chainClockOffset', chainId],
    queryFn: async () => {
      const { timestamp } = await getBlock(config, { chainId });
      return Number(timestamp) - Math.trunc(Date.now() / 1000);
    },
    enabled,
    refetchInterval: 60_000,
  });
  return data ?? (isError ? 0 : undefined);
}
