import { addresses } from '@session/contracts';
import { ServiceNodeContributionAbi } from '@session/contracts/abis';
import type { AcceptedActionStatus } from '@spicenet-io/spiceflow-ui';
import {
  type Address,
  type Hash,
  type PublicClient,
  type TransactionReceipt,
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  erc20Abi,
  zeroAddress,
} from 'viem';
import {
  type StakeOrder,
  checkStake,
  confirmStake,
  hasContribution,
  liveNodeAbi,
  matchesStake,
  originalDelivery,
  sesh,
  stakeCalls,
  stakeKey,
} from '../app/stake/[address]/stakeOrder';

const owner = '0x0000000000000000000000000000000000000001';
const beneficiary = '0x0000000000000000000000000000000000000002';
const node = {
  address: '0x0000000000000000000000000000000000000003',
  operator_address: '0x0000000000000000000000000000000000000004',
  service_node_pubkey: '1'.repeat(64),
  fee: 4000,
  manual_finalize: false,
} as unknown as StakeOrder['node'];
const order = {
  node,
  owner,
  beneficiary,
  amount: 1453104947358n,
  shortfall: 100000000000n,
} as const;
const context = {
  chainId: 42161,
  userAddress: owner,
  executorAddress: owner,
  beneficiary: owner,
  destinationToken: sesh.address,
} as const;
const calls = stakeCalls(order, order.shortfall, context);
const hash = ('0x' + 'f'.repeat(64)) as Hash;
const receipt = {
  status: 'success',
  transactionHash: hash,
  blockNumber: 123n,
  from: owner,
  to: node.address,
  logs: [
    {
      address: node.address,
      topics: encodeEventTopics({
        abi: liveNodeAbi,
        eventName: 'NewContribution',
        args: { contributor: owner },
      }),
      data: encodeAbiParameters(
        [{ type: 'address' }, { type: 'uint256' }],
        [beneficiary, order.amount]
      ),
    },
  ],
} as unknown as TransactionReceipt;

function client(overrides: Record<string, unknown> = {}, reward: Address = beneficiary) {
  const values: Record<string, unknown> = {
    deployedContracts: true,
    SESH: sesh.address,
    stakingRewardsContract: addresses.ServiceNodeRewards[42161],
    status: 1,
    serviceNodeParams: {
      serviceNodePubkey: BigInt('0x' + node.service_node_pubkey),
      fee: node.fee,
    },
    operator: node.operator_address,
    manualFinalize: false,
    stakingRequirement: 25000000000000n,
    totalContribution: 14828265368496n,
    totalReservedContribution: 0n,
    reservedContributions: [0n, false],
    minimumContribution: order.amount,
    contributions: 0n,
    balanceOf: order.amount - order.shortfall,
    ...overrides,
  };
  return {
    getCode: async () => overrides.code,
    multicall: async ({ contracts }: { contracts: { functionName: string }[] }) =>
      contracts.map(({ functionName }) => values[functionName]),
    getTransactionReceipt: async () => receipt,
    readContract: async ({ blockNumber }: { blockNumber: bigint }) => {
      expect(blockNumber).toBe(receipt.blockNumber);
      return [[owner], [reward], [order.amount]];
    },
  } as unknown as PublicClient;
}

describe('Session wallet funding', () => {
  it('delivers only the gap but approves and contributes the entire chosen stake', () => {
    const [approval, contribution] = calls;
    expect(approval?.to).toBe(sesh.address);
    expect(contribution?.to).toBe(node.address);
    expect(calls.map((call) => call.value)).toEqual([0n, 0n]);
    expect(decodeFunctionData({ abi: erc20Abi, data: approval!.data })).toEqual({
      functionName: 'approve',
      args: [node.address, order.amount],
    });
    expect(
      decodeFunctionData({ abi: ServiceNodeContributionAbi, data: contribution!.data })
    ).toEqual({
      functionName: 'contributeFunds',
      args: [order.amount, beneficiary],
    });
  });

  it('rejects zero, inexact or redirected delivery', () => {
    for (const amount of [0n, order.shortfall - 1n, order.shortfall + 1n])
      expect(() => stakeCalls(order, amount, context)).toThrow();
    for (const change of [
      { chainId: 1 },
      { executorAddress: beneficiary },
      { beneficiary },
      { destinationToken: zeroAddress },
    ] as const)
      expect(() => stakeCalls(order, order.shortfall, { ...context, ...change })).toThrow();
  });

  it('keeps recovery stable after delivery and checks both saved calls', () => {
    const saved = {
      chainId: 42161,
      recoveryKey: stakeKey(order),
      executor: owner,
      inputToken: sesh.address,
      inputAmount: String(order.shortfall),
      calls: calls.map((call) => ({ ...call, value: '0' })),
    } as NonNullable<AcceptedActionStatus['externalExecution']>;
    const pending = { externalExecution: saved, user: owner } as AcceptedActionStatus;
    const delivered = { ...order, shortfall: 0n };
    expect(originalDelivery(delivered, owner, [pending])).toBe(order.shortfall);
    expect(originalDelivery(delivered, beneficiary, [pending])).toBeUndefined();
    expect(originalDelivery(delivered, owner, [])).toBeUndefined();
    expect(matchesStake(delivered, saved)).toBe(true);
    expect(matchesStake({ ...order, beneficiary: owner }, saved)).toBe(false);
    expect(matchesStake({ ...order, amount: order.amount + 1n }, saved)).toBe(false);
    expect(matchesStake({ ...order, node: { ...node, fee: 4100 } }, saved)).toBe(false);
    expect(matchesStake(order, { ...saved, calls: saved.calls.slice().reverse() })).toBe(false);
  });

  it('checks fresh balance, eligibility, reservation, fee and remaining capacity', async () => {
    await checkStake(client(), order, false);
    await checkStake(client({ code: '0xef0100' + 'ab'.repeat(20) }), order, false);
    await expect(checkStake(client({ code: '0x6000' }), order, false)).rejects.toThrow();
    await checkStake(
      client({
        totalReservedContribution: order.amount,
        reservedContributions: [order.amount, false],
      }),
      order,
      false
    );
    for (const change of [
      { deployedContracts: false },
      { status: 2 },
      { SESH: zeroAddress },
      { stakingRewardsContract: zeroAddress },
      { minimumContribution: order.amount + 1n },
      { totalReservedContribution: 9000000000000n },
      { reservedContributions: [order.amount + 1n, false] },
      { contributions: 1n },
      { balanceOf: order.amount - order.shortfall + 1n },
      { manualFinalize: true },
      {
        serviceNodeParams: {
          serviceNodePubkey: BigInt('0x' + node.service_node_pubkey),
          fee: 4100,
        },
      },
    ])
      await expect(checkStake(client(change), order, false)).rejects.toThrow();
    await expect(checkStake(client(), order, true)).rejects.toThrow();
    await checkStake(client({ balanceOf: order.amount }), order, true);
  });

  it('requires a successful node receipt and the same beneficiary in recorded contributions', async () => {
    expect(hasContribution(order, hash, receipt)).toBe(true);
    expect(hasContribution(order, hash, { ...receipt, status: 'reverted' })).toBe(false);
    expect(hasContribution(order, hash, { ...receipt, from: beneficiary })).toBe(false);
    expect(hasContribution(order, hash, { ...receipt, logs: [] })).toBe(false);
    expect(hasContribution({ ...order, beneficiary: owner }, hash, receipt)).toBe(false);
    await confirmStake(client(), order, hash);
    await expect(confirmStake(client({}, owner), order, hash)).rejects.toThrow();
  });
});
