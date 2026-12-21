import { SENT_DECIMALS, SENT_SYMBOL, addresses } from '@session/contracts';
import {
  ServiceNodeContributionFactoryAbi,
  ServiceNodeContributionAbi as abi,
} from '@session/contracts/abis';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type { ContributionContract } from '@session/staking-api-js/schema';
import type { AcceptedActionStatus, BuildActionCallsContext } from '@spicenet-io/spiceflow-ui';
import {
  type Address,
  type Hash,
  type PublicClient,
  type TransactionReceipt,
  encodeFunctionData,
  erc20Abi,
  isAddressEqual,
  keccak256,
  parseAbi,
  parseEventLogs,
  stringToHex,
  zeroAddress,
} from 'viem';
import { arbitrum } from 'viem/chains';

// The deployed factory creates nodes with the renamed token getter and beneficiary event.
// Keep the generated ABI intact for older nodes and the ordinary staking flow.
export const liveNodeAbi = parseAbi([
  'function SESH() view returns (address)',
  'event NewContribution(address indexed contributor, address beneficiary, uint256 amount)',
]);

export const sesh = {
  address: addresses.Token[arbitrum.id],
  chainId: arbitrum.id,
  decimals: SENT_DECIMALS,
  symbol: SENT_SYMBOL,
};

export type StakeOrder = {
  node: Pick<
    ContributionContract,
    'address' | 'fee' | 'service_node_pubkey' | 'operator_address' | 'manual_finalize'
  >;
  owner: Address;
  beneficiary: Address;
  amount: bigint;
  shortfall: bigint;
};

// A delivery changes the wallet balance. The same stake must still find its original action.
export function stakeKey({ node, owner, beneficiary, amount }: StakeOrder) {
  const fields = [
    arbitrum.id,
    node.address,
    node.service_node_pubkey,
    node.fee,
    node.manual_finalize,
    owner,
    beneficiary,
    amount,
  ];
  return `session-${keccak256(stringToHex(fields.join(':').toLowerCase()))}`;
}

function calls({ node, amount, beneficiary }: StakeOrder) {
  return [
    {
      to: sesh.address,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: 'approve',
        args: [node.address, amount],
      }),
      value: 0n,
    },
    {
      to: node.address,
      data: encodeFunctionData({
        abi,
        functionName: 'contributeFunds',
        args: [amount, beneficiary],
      }),
      value: 0n,
    },
  ];
}

export function stakeCalls(order: StakeOrder, output: bigint, ctx: BuildActionCallsContext) {
  if (
    output <= 0n ||
    output !== order.shortfall ||
    output > order.amount ||
    ctx.chainId !== arbitrum.id ||
    !isAddressEqual(ctx.destinationToken, sesh.address) ||
    !ctx.executorAddress ||
    !isAddressEqual(ctx.executorAddress, order.owner) ||
    !ctx.beneficiary ||
    !isAddressEqual(ctx.beneficiary, order.owner)
  )
    throw new Error('Funding must deliver the missing SESH to the staking wallet.');
  return calls(order);
}

export function matchesStake(
  order: StakeOrder,
  original: NonNullable<AcceptedActionStatus['externalExecution']>
) {
  return (
    original.recoveryKey === stakeKey(order) &&
    original.chainId === arbitrum.id &&
    original.executor.toLowerCase() === order.owner.toLowerCase() &&
    original.inputToken.toLowerCase() === sesh.address.toLowerCase() &&
    BigInt(original.inputAmount) > 0n &&
    BigInt(original.inputAmount) <= order.amount &&
    original.calls.length === 2 &&
    calls(order).every((call, index) => {
      const saved = original.calls[index];
      return (
        saved &&
        saved.to.toLowerCase() === call.to.toLowerCase() &&
        saved.data.toLowerCase() === call.data &&
        BigInt(saved.value) === 0n
      );
    })
  );
}

export function originalDelivery(
  order: StakeOrder,
  embedded: Address,
  actions: AcceptedActionStatus[]
) {
  const action = actions.find(
    (item) =>
      item.user.toLowerCase() === embedded.toLowerCase() &&
      item.externalExecution &&
      matchesStake(order, item.externalExecution)
  );
  return action?.externalExecution ? BigInt(action.externalExecution.inputAmount) : undefined;
}

const hexPrefix = /^0x/;
const delegatedAccount = /^0xef0100[0-9a-f]{40}$/i;

export async function checkStake(client: PublicClient, order: StakeOrder, resume: boolean) {
  const { node, amount, owner, beneficiary, shortfall } = order;
  const code = await client.getCode({ address: owner });
  // The SDK can resume direct top-level wallet transactions only.
  if (code && code !== '0x' && !delegatedAccount.test(code))
    throw new Error(
      'This wallet cannot resume cross-chain staking. Stake from your Arbitrum balance.'
    );
  const contract = { address: node.address, abi };
  const [
    enrolled,
    token,
    rewards,
    status,
    params,
    operator,
    manual,
    requirement,
    total,
    reserved,
    [own, received],
    minimum,
    existing,
    balance,
  ] = await client.multicall({
    allowFailure: false,
    contracts: [
      {
        address: addresses.ServiceNodeContributionFactory[arbitrum.id],
        abi: ServiceNodeContributionFactoryAbi,
        functionName: 'deployedContracts',
        args: [node.address],
      },
      { address: node.address, abi: liveNodeAbi, functionName: 'SESH' },
      { ...contract, functionName: 'stakingRewardsContract' },
      { ...contract, functionName: 'status' },
      { ...contract, functionName: 'serviceNodeParams' },
      { ...contract, functionName: 'operator' },
      { ...contract, functionName: 'manualFinalize' },
      { ...contract, functionName: 'stakingRequirement' },
      { ...contract, functionName: 'totalContribution' },
      { ...contract, functionName: 'totalReservedContribution' },
      { ...contract, functionName: 'reservedContributions', args: [owner] },
      { ...contract, functionName: 'minimumContribution' },
      { ...contract, functionName: 'contributions', args: [owner] },
      { address: sesh.address, abi: erc20Abi, functionName: 'balanceOf', args: [owner] },
    ],
  });
  if (
    !enrolled ||
    !isAddressEqual(token, sesh.address) ||
    !isAddressEqual(rewards, addresses.ServiceNodeRewards[arbitrum.id]) ||
    status !== CONTRIBUTION_CONTRACT_STATUS.OpenForPublicContrib ||
    params.serviceNodePubkey !== BigInt(`0x${node.service_node_pubkey.replace(hexPrefix, '')}`) ||
    params.fee !== node.fee ||
    !isAddressEqual(operator, node.operator_address) ||
    manual !== node.manual_finalize ||
    existing !== 0n ||
    received ||
    isAddressEqual(beneficiary, zeroAddress) ||
    amount <= 0n ||
    (own === 0n ? minimum === 0n || amount < minimum : amount < own) ||
    amount > requirement - total - reserved + own
  )
    throw new Error('The node or its available stake has changed. Review the node again.');
  if (resume ? balance < amount : shortfall <= 0n || balance + shortfall !== amount)
    throw new Error('Your SESH balance changed. Review your stake again.');
}

export function hasContribution(order: StakeOrder, hash: Hash, receipt: TransactionReceipt) {
  return (
    receipt.status === 'success' &&
    receipt.transactionHash === hash &&
    isAddressEqual(receipt.from, order.owner) &&
    !!receipt.to &&
    isAddressEqual(receipt.to, order.node.address) &&
    parseEventLogs({ abi: liveNodeAbi, logs: receipt.logs, eventName: 'NewContribution' }).some(
      ({ address, args }) =>
        isAddressEqual(address, order.node.address) &&
        isAddressEqual(args.contributor, order.owner) &&
        isAddressEqual(args.beneficiary, order.beneficiary) &&
        args.amount === order.amount
    )
  );
}

export async function confirmStake(client: PublicClient, order: StakeOrder, hash: Hash) {
  const receipt = await client.getTransactionReceipt({ hash });
  if (!hasContribution(order, hash, receipt))
    throw new Error('Could not confirm the contribution receipt.');
  const [owners, rewards, amounts] = await client.readContract({
    address: order.node.address,
    abi,
    functionName: 'getContributions',
    blockNumber: receipt.blockNumber,
  });
  const index = owners.findIndex((owner) => isAddressEqual(owner, order.owner));
  const beneficiary = rewards[index];
  if (
    amounts[index] !== order.amount ||
    !beneficiary ||
    !isAddressEqual(beneficiary, order.beneficiary)
  )
    throw new Error('Could not verify your stake and rewards address.');
}
