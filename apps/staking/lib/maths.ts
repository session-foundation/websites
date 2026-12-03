import type { ReservedContributorStruct } from '@/hooks/useCreateOpenNodeRegistration';
import {
  type ContributionContractContributor,
  type StakeContributor,
  isContributionContractContributor,
} from '@session/staking-api-js/schema';
import type { EthereumAddress } from '@session/util-crypto/keys';
import { areEthereumAddressesEqual } from '@session/util-crypto/string';

const SESSION_NODE_FULL_STAKE_AMOUNT = 25_000_000000000n;

/** amount in seconds for time-based notifications (2 minutes) */
const SESSION_NODE_SOON_TIME = 120_000;

/**
 * A contract's total stake so far, and the range the next contribution may take.
 * @param fullStake - The contract's staking requirement: SESH's by default.
 */
export const parseContributorDetails = (
  contributors: Array<ReservedContributorStruct> = [],
  fullStake: bigint = SESSION_NODE_FULL_STAKE_AMOUNT
) => {
  let totalStaked = 0n;

  for (const contributor of contributors) {
    const amount = contributor.amount;
    totalStaked += amount;
  }

  if (totalStaked > fullStake) {
    throw new Error(
      `Total staked amount must be less than or equal to the full stake amount: ${totalStaked}`
    );
  }

  const remainingStake = fullStake - totalStaked;

  const min = calcMinimumContribution(
    remainingStake,
    BigInt(contributors.length),
    // If no contributors the first has to be the operator
    contributors.length ? 10n : 1n
  );

  return {
    maxStake: remainingStake,
    minStake: min,
    totalStaked: totalStaked,
  };
};

function calcMinimumContribution(
  contributionRemaining: bigint,
  numContributors: bigint,
  maxNumContributors: bigint
): bigint {
  if (maxNumContributors < numContributors) {
    throw new Error(
      `Number of contributors must be less than or equal to the max number of contributors. Max: ${maxNumContributors}, Current: ${numContributors}`
    );
  }

  if (contributionRemaining < 0n) {
    throw new Error(`contributionRemaining must be non-negative: ${contributionRemaining}`);
  }

  if (numContributors < 0n) {
    throw new Error(`numContributors must be non-negative: ${numContributors}`);
  }

  if (maxNumContributors < 0n) {
    throw new Error(`maxNumContributors must be non-negative, ${maxNumContributors}`);
  }

  let result: bigint;
  if (numContributors === 0n) {
    // Equivalent to Math.ceil(contributionRemaining / 4)
    result = contributionRemaining / 4n;
  } else {
    const slotsRemaining = maxNumContributors - numContributors;
    // Equivalent to Math.ceil(contributionRemaining / slotsRemaining)
    if (slotsRemaining) {
      result = (contributionRemaining + slotsRemaining - 1n) / slotsRemaining;
    } else {
      return 0n;
    }
  }
  return result;
}

export const getContributionRangeFromContributors = (
  contributors: Array<StakeContributor | ContributionContractContributor> = [],
  fullStake?: bigint
) =>
  parseContributorDetails(
    contributors.map((contributor) => {
      return {
        amount:
          contributor.amount ||
          (isContributionContractContributor(contributor) ? contributor.reserved : 0n),
        addr: contributor.address,
      };
    }),
    fullStake
  );

export const getContributionRangeFromContributorsIgnoreAddress = (
  contributors: Array<StakeContributor | ContributionContractContributor> = [],
  address?: EthereumAddress
) =>
  getContributionRangeFromContributors(
    contributors.filter(
      ({ address: contributorAddress }) => !areEthereumAddressesEqual(contributorAddress, address)
    )
  );

export const getTotalStaked = (
  contributors: Array<StakeContributor | ContributionContractContributor> = []
) => contributors.reduce((acc, { amount }) => acc + amount, 0n);

/**
 * Checks if a given date is in the past or `soon`
 * @see {@link SESSION_NODE_SOON_TIME}
 * @param date - The date to check.
 * @returns `true` if the date is in the past or `soon`, `false` otherwise.
 */
export const isDateSoonOrPast = (date: Date | null): boolean =>
  !!(date && Date.now() > date.getTime() - SESSION_NODE_SOON_TIME);
