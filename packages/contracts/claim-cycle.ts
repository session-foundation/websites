/**
 * Where a token's claim limit stands now, on the chain's clock (`nowSeconds` plus `chainOffset`): how
 * much the current cycle has claimed, and when it ends, on this computer's clock (milliseconds). The
 * contract restarts the count when a claim falls in a later cycle than the stored `cycle`. The offset
 * can come out short, so a stored cycle ahead of the computed one is the current one.
 */
export function claimCycleNow({
  claimCycle,
  chainOffset,
  cycle,
  claimed,
  nowSeconds,
}: {
  claimCycle?: bigint;
  chainOffset?: number;
  cycle?: bigint;
  claimed?: bigint;
  nowSeconds: number;
}): { currentClaimTotal?: bigint; cycleEndsAt?: number } {
  if (!claimCycle || chainOffset === undefined) return {};
  const computed = BigInt(nowSeconds + chainOffset) / claimCycle;
  const current = cycle !== undefined && cycle > computed ? cycle : computed;
  return {
    currentClaimTotal:
      claimed === undefined || cycle === undefined ? undefined : cycle === current ? claimed : 0n,
    cycleEndsAt: (Number((current + 1n) * claimCycle) - chainOffset) * 1000,
  };
}
