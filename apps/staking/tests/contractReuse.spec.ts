import { CONTRIBUTION_CONTRACT_STATUS as STATUS } from '@session/staking-api-js/enums';
import type { Address } from 'viem';
import { blockingContract, pickReusableContract, unusableNodeContract } from '../lib/contract-reuse';

const OPERATOR = '0x1111111111111111111111111111111111111111' as Address;
const OTHER = '0x2222222222222222222222222222222222222222' as Address;
const FOLD = '0x3333333333333333333333333333333333333333' as Address;
const SESH = '0x4444444444444444444444444444444444444444' as Address;
const address = (n: number) => `0x${n.toString(16).padStart(40, '0')}` as Address;

const idle = (n: number, overrides = {}) => ({
  address: address(n),
  operator: OPERATOR,
  status: STATUS.Finalized,
  token: FOLD,
  stakingRequirement: 16_000n,
  maxContributors: 10n,
  ...overrides,
});

const pick = (contracts: Array<ReturnType<typeof idle>>, nodeContract?: Address) =>
  pickReusableContract({
    contracts,
    operator: OPERATOR,
    token: FOLD,
    stakingRequirement: 16_000n,
    maxContributors: 10n,
    nodeContract,
  });

describe('pickReusableContract', () => {
  it('takes a finalized or empty contract of the operator, in the same token and terms', () => {
    expect(pick([idle(1)])).toBe(address(1));
    expect(pick([idle(1, { status: STATUS.WaitForOperatorContrib })])).toBe(address(1));
  });

  it('leaves contracts that hold contributions', () => {
    expect(pick([idle(1, { status: STATUS.OpenForPublicContrib })])).toBeNull();
    expect(pick([idle(1, { status: STATUS.WaitForFinalized })])).toBeNull();
  });

  it("leaves another operator's, another token's and other terms' contracts", () => {
    expect(pick([idle(1, { operator: OTHER })])).toBeNull();
    expect(pick([idle(1, { token: SESH })])).toBeNull();
    expect(pick([idle(1, { stakingRequirement: 15_000n })])).toBeNull();
    expect(pick([idle(1, { maxContributors: 9n })])).toBeNull();
  });

  it('leaves contracts from before the upgrade, which have no token', () => {
    expect(pick([idle(1, { token: undefined })])).toBeNull();
  });

  it('compares addresses whatever their case', () => {
    expect(pick([idle(1, { operator: OPERATOR.toUpperCase().replace('0X', '0x') })])).toBe(address(1));
  });

  it("prefers the contract that holds this node's keys", () => {
    expect(pick([idle(1), idle(2)], address(2))).toBe(address(2));
    expect(pick([idle(1), idle(2)])).toBe(address(1));
  });
});

describe('unusableNodeContract', () => {
  const unusable = (contract: ReturnType<typeof idle>) =>
    unusableNodeContract({
      contracts: [contract],
      operator: OPERATOR,
      token: FOLD,
      stakingRequirement: 16_000n,
      maxContributors: 10n,
      nodeContract: contract.address,
    });

  it("is the operator's node contract from before the upgrade, which has no token", () => {
    expect(unusable(idle(1, { token: undefined, status: STATUS.WaitForOperatorContrib }))).toBe(address(1));
  });

  it("is the operator's node contract made for another token or other terms", () => {
    expect(unusable(idle(1, { token: SESH }))).toBe(address(1));
    expect(unusable(idle(1, { stakingRequirement: 15_000n }))).toBe(address(1));
    expect(unusable(idle(1, { maxContributors: 9n }))).toBe(address(1));
  });

  it('is none when the node contract fits the registration', () => {
    expect(unusable(idle(1, { status: STATUS.WaitForOperatorContrib }))).toBeNull();
  });

  it("is none for another operator's contract, or while the operator isn't known", () => {
    expect(unusable(idle(1, { operator: OTHER, token: undefined }))).toBeNull();
    expect(unusable(idle(1, { operator: undefined, token: undefined }))).toBeNull();
  });

  it('is none for a node without a contract', () => {
    expect(
      unusableNodeContract({
        contracts: [idle(1, { token: undefined })],
        operator: OPERATOR,
        token: FOLD,
        stakingRequirement: 16_000n,
        maxContributors: 10n,
      })
    ).toBeNull();
  });
});

describe('blockingContract', () => {
  const contract = (status: number, operator = OTHER) => ({
    address: address(9),
    operator_address: operator,
    status,
  });
  const block = (status: number, operator = OTHER, closedByUpgrade = false) =>
    blockingContract({ nodeContract: contract(status, operator), operator: OPERATOR, closedByUpgrade });

  it("blocks on another operator's contract holding contributions", () => {
    expect(block(STATUS.OpenForPublicContrib)?.address).toBe(address(9));
    expect(block(STATUS.WaitForFinalized)?.address).toBe(address(9));
  });

  it("ignores another operator's empty or finalized contract", () => {
    expect(block(STATUS.WaitForOperatorContrib)).toBeNull();
    expect(block(STATUS.Finalized)).toBeNull();
  });

  it("ignores the operator's own contract, and one the upgrade closed", () => {
    expect(block(STATUS.OpenForPublicContrib, OPERATOR)).toBeNull();
    expect(block(STATUS.OpenForPublicContrib, OTHER, true)).toBeNull();
  });

  it('ignores a node without a contract', () => {
    expect(blockingContract({ nodeContract: null, operator: OPERATOR, closedByUpgrade: false })).toBeNull();
  });
});
