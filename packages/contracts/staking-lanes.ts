import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import type { Address } from 'viem';

/** SESH, or the token nodes stake once the rewards contract has one (FOLD). */
export enum STAKING_LANE {
  SESH = 'sesh',
  NEW_TOKEN = 'newToken',
}

export type StakingToken = {
  lane: STAKING_LANE;
  address: Address;
  symbol: string;
  decimals: number;
  /** A node's staking requirement in this token */
  requirement: bigint;
};

/** A grandfathering entry's `expiry` while its node is staked (uint64's maximum): a marker, not a time. */
export const GRANDFATHERED_STAKED = 2n ** 64n - 1n;

/** Whether a grandfathering entry still lets the node stake SESH at `nowSeconds`. */
export function isGrandfatheredAt(
  entry: { beneficiary?: Address; expiry?: bigint },
  nowSeconds: number
): entry is { beneficiary: Address; expiry: bigint } {
  return !!entry.beneficiary && entry.expiry !== undefined && entry.expiry >= BigInt(nowSeconds);
}

/**
 * Whether a SESH contract for a node with this grandfathering entry can still register it at
 * `nowSeconds`: the contract refunds every stake instead once the entry has run out, or when it names
 * another beneficiary than the operator's.
 */
export function seshContractRegistrableAt(
  entry: { beneficiary?: Address; expiry?: bigint },
  operatorBeneficiary: string | null | undefined,
  nowSeconds: number
) {
  return (
    isGrandfatheredAt(entry, nowSeconds) &&
    (!operatorBeneficiary || entry.beneficiary.toLowerCase() === operatorBeneficiary.toLowerCase())
  );
}

/**
 * The tokens a node may stake: the new token once the rewards contract has one and the network takes
 * it, and SESH before the contract has one or while the node is grandfathered. A vesting contract holds
 * SESH only.
 */
export function stakingLanesFor({
  sesh,
  newToken,
  isGrandfathered,
  isVesting,
  networkTakesNewToken,
}: {
  sesh?: StakingToken;
  newToken?: StakingToken;
  isGrandfathered: boolean;
  isVesting: boolean;
  /** The network ignores a stake in the new token made before its hard fork, for good. */
  networkTakesNewToken: boolean;
}): Array<StakingToken> {
  if (!newToken) return sesh ? [sesh] : [];
  const seshLane = sesh && isGrandfathered ? [sesh] : [];
  return isVesting || !networkTakesNewToken ? seshLane : [...seshLane, newToken];
}

/** An amount of a token, with its symbol: `25,000 SESH`, `16,000 FOLD`, `0.77 USDC`. */
export const formatTokenBigInt = (
  value: bigint | null | undefined,
  token: Pick<StakingToken, 'symbol' | 'decimals'>,
  decimals?: number
) => `${value ? formatBigIntTokenValue(value, token.decimals, decimals) : 0} ${token.symbol}`;

/**
 * The staking token at `address`: a node's `staking_token` or a contribution contract's `TOKEN()`.
 * No address means SESH, as with nodes and contracts from before the upgrade. Undefined while the
 * tokens are loading or for an address that is neither.
 */
export function stakingTokenFor(
  { sesh, newToken }: { sesh?: StakingToken; newToken?: StakingToken },
  address?: Address | null
): StakingToken | undefined {
  if (!address) return sesh;
  const lower = address.toLowerCase();
  if (sesh && sesh.address.toLowerCase() === lower) return sesh;
  if (newToken && newToken.address.toLowerCase() === lower) return newToken;
  return undefined;
}

/** The least an operator stakes into a multi-contributor contract: a quarter of the requirement, rounded up. */
export const minimumOperatorStake = (token: StakingToken) => (token.requirement - 1n) / 4n + 1n;
