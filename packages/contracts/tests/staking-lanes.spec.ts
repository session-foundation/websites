import {
  STAKING_LANE,
  type StakingToken,
  isGrandfatheredAt,
  seshContractRegistrableAt,
  minimumOperatorStake,
  stakingLanesFor,
  stakingTokenFor,
} from '../staking-lanes';

const sesh: StakingToken = {
  lane: STAKING_LANE.SESH,
  address: '0x00000000000000000000000000000000000000aa',
  symbol: 'SESH',
  decimals: 9,
  requirement: 25_000n * 10n ** 9n,
};
const fold: StakingToken = {
  lane: STAKING_LANE.NEW_TOKEN,
  address: '0x0000000000000000000000000000000000000002',
  symbol: 'FOLD',
  decimals: 18,
  requirement: 16_000n * 10n ** 18n,
};
const beneficiary = '0x0000000000000000000000000000000000000003';

describe('stakingLanesFor', () => {
  const lanes = (node: { newToken?: typeof fold; isGrandfathered: boolean; isVesting?: boolean; networkTakesNewToken?: boolean }) =>
    stakingLanesFor({ sesh, isVesting: false, networkTakesNewToken: true, ...node });

  test('before the upgrade, every node stakes SESH', () => {
    expect(lanes({ isGrandfathered: false, networkTakesNewToken: false })).toEqual([sesh]);
  });

  test('after it, a grandfathered node chooses, and any other stakes the new token', () => {
    expect(lanes({ newToken: fold, isGrandfathered: true })).toEqual([sesh, fold]);
    expect(lanes({ newToken: fold, isGrandfathered: false })).toEqual([fold]);
  });

  test('a vesting contract stakes SESH, so only for a grandfathered node', () => {
    expect(lanes({ newToken: fold, isGrandfathered: true, isVesting: true })).toEqual([sesh]);
    expect(lanes({ newToken: fold, isGrandfathered: false, isVesting: true })).toEqual([]);
  });

  test('until the network takes the new token, only a grandfathered node can stake, in SESH', () => {
    expect(lanes({ newToken: fold, isGrandfathered: true, networkTakesNewToken: false })).toEqual([sesh]);
    expect(lanes({ newToken: fold, isGrandfathered: false, networkTakesNewToken: false })).toEqual([]);
  });
});

describe('isGrandfatheredAt', () => {
  test('needs a beneficiary and an expiry not yet passed', () => {
    expect(isGrandfatheredAt({ beneficiary, expiry: 100n }, 100)).toBe(true);
    expect(isGrandfatheredAt({ beneficiary, expiry: 99n }, 100)).toBe(false);
    expect(isGrandfatheredAt({ expiry: 2n ** 64n - 1n }, 100)).toBe(false);
    expect(isGrandfatheredAt({}, 100)).toBe(false);
  });
});

describe('seshContractRegistrableAt', () => {
  test("needs the node's window open, for the operator's beneficiary", () => {
    expect(seshContractRegistrableAt({ beneficiary, expiry: 100n }, beneficiary.toLowerCase(), 100)).toBe(true);
    expect(seshContractRegistrableAt({ beneficiary, expiry: 100n }, undefined, 100)).toBe(true);
    expect(seshContractRegistrableAt({ beneficiary, expiry: 99n }, beneficiary, 100)).toBe(false);
    expect(seshContractRegistrableAt({ beneficiary, expiry: 100n }, fold.address, 100)).toBe(false);
    expect(seshContractRegistrableAt({ expiry: 0n }, beneficiary, 100)).toBe(false);
  });
});

describe('minimumOperatorStake', () => {
  test('is a quarter of the requirement, rounded up', () => {
    expect(minimumOperatorStake(sesh)).toBe(6_250n * 10n ** 9n);
    expect(minimumOperatorStake({ ...fold, requirement: 10n })).toBe(3n);
  });
});

describe('stakingTokenFor', () => {
  test('finds the token by address, whatever its case', () => {
    expect(stakingTokenFor({ sesh, newToken: fold }, fold.address)).toBe(fold);
    expect(stakingTokenFor({ sesh, newToken: fold }, '0x00000000000000000000000000000000000000AA')).toBe(sesh);
  });

  test('no address is SESH, and an unknown one is undefined', () => {
    expect(stakingTokenFor({ sesh, newToken: fold }, null)).toBe(sesh);
    expect(stakingTokenFor({ sesh }, fold.address)).toBeUndefined();
  });
});
