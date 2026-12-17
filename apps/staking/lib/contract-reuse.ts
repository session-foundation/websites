import type { ContributionContractOnChain } from '@session/contracts/hooks/ContractReuse';
import { CONTRIBUTION_CONTRACT_STATUS } from '@session/staking-api-js/enums';
import type { Address } from 'viem';

const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

type RegistrationTerms = {
  operator: Address;
  token: Address;
  stakingRequirement: bigint;
  maxContributors: bigint;
};

/** Whether the contract is the operator's and was made for the token and terms the registration needs. */
const isSetUpFor = (contract: ContributionContractOnChain, terms: RegistrationTerms) =>
  same(contract.operator, terms.operator) &&
  same(contract.token, terms.token) &&
  contract.stakingRequirement === terms.stakingRequirement &&
  contract.maxContributors === terms.maxContributors;

/**
 * The operator's contract a registration can take over with `resetUpdateAndContribute` instead of
 * deploying one: idle (finalized, or waiting for the operator's first contribution), and made for the
 * same token, staking requirement and number of contributors as a new contract would be. One that
 * still holds this node's keys is preferred, so a registration resumed after a withdrawal keeps it.
 */
export function pickReusableContract({
  contracts,
  nodeContract,
  ...terms
}: RegistrationTerms & {
  contracts: Array<ContributionContractOnChain>;
  /** The node's latest contract, by its keys */
  nodeContract?: Address | null;
}): Address | null {
  const reusable = contracts.filter(
    (c) =>
      (c.status === CONTRIBUTION_CONTRACT_STATUS.Finalized ||
        c.status === CONTRIBUTION_CONTRACT_STATUS.WaitForOperatorContrib) &&
      isSetUpFor(c, terms)
  );
  return (
    (reusable.find((c) => same(c.address, nodeContract ?? undefined)) ?? reusable[0])?.address ??
    null
  );
}

/**
 * The node's contract that the registration has to leave alone: the operator's own, but made for
 * another token or other terms (one from before the upgrade has no token at all), so a contribution
 * to it reverts. The registration deploys a new one instead. Null while its operator isn't known.
 */
export function unusableNodeContract({
  contracts,
  nodeContract,
  ...terms
}: RegistrationTerms & {
  contracts: Array<ContributionContractOnChain>;
  /** The node's latest contract, by its keys */
  nodeContract?: Address | null;
}): Address | null {
  const contract = contracts.find((c) => same(c.address, nodeContract ?? undefined));
  if (!contract || !same(contract.operator, terms.operator)) return null;
  return isSetUpFor(contract, terms) ? null : contract.address;
}

/**
 * The node's contract from another operator that stops this registration: one holding contributions
 * could still register the node under that operator, so its operator has to withdraw or reset it
 * first. An empty one is ignored, as is one the upgrade closed (it can never register the node).
 */
export function blockingContract({
  nodeContract,
  operator,
  closedByUpgrade,
}: {
  nodeContract?: { address: Address; operator_address: Address; status: number } | null;
  operator: Address;
  closedByUpgrade: boolean;
}) {
  if (!nodeContract || closedByUpgrade || same(nodeContract.operator_address, operator))
    return null;
  return nodeContract.status === CONTRIBUTION_CONTRACT_STATUS.OpenForPublicContrib ||
    nodeContract.status === CONTRIBUTION_CONTRACT_STATUS.WaitForFinalized
    ? nodeContract
    : null;
}
