import { claimCycleNow } from '@session/contracts/claim-cycle';

const cycle = 43_200n;

describe('claimCycleNow', () => {
  it('counts what the stored cycle claimed when the chain is still in it', () => {
    expect(claimCycleNow({ claimCycle: cycle, chainOffset: 0, cycle: 3n, claimed: 5n, nowSeconds: 43_200 * 3 + 5 })).toEqual({
      currentClaimTotal: 5n,
      cycleEndsAt: 43_200 * 4 * 1000,
    });
  });

  it('starts the count again once the chain is in a later cycle', () => {
    expect(claimCycleNow({ claimCycle: cycle, chainOffset: 0, cycle: 2n, claimed: 5n, nowSeconds: 43_200 * 3 + 5 }).currentClaimTotal).toBe(0n);
  });

  it('goes by the chain clock, not this computer: a chain a cycle ahead is in the stored cycle', () => {
    const now = 43_200 * 2 + 5;
    expect(claimCycleNow({ claimCycle: cycle, chainOffset: 43_200, cycle: 3n, claimed: 5n, nowSeconds: now })).toEqual({
      currentClaimTotal: 5n,
      cycleEndsAt: (43_200 * 4 - 43_200) * 1000,
    });
  });

  it('takes a stored cycle ahead of the computed one as current, the offset being a lower bound', () => {
    expect(claimCycleNow({ claimCycle: cycle, chainOffset: 0, cycle: 4n, claimed: 5n, nowSeconds: 43_200 * 3 + 5 })).toEqual({
      currentClaimTotal: 5n,
      cycleEndsAt: 43_200 * 5 * 1000,
    });
  });

  it('knows nothing before the chain clock is read', () => {
    expect(claimCycleNow({ claimCycle: cycle, cycle: 3n, claimed: 5n, nowSeconds: 0 })).toEqual({});
  });
});
