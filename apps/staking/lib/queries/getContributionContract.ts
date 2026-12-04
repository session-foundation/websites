import type { SessionStakingClient } from '@session/staking-api-js/client';
import { contributionContractResponseSchema } from '@session/staking-api-js/schema';

/** The contribution contract at `address`, or null when the backend doesn't have it. */
export const getContributionContract = async (
  client: SessionStakingClient,
  { address }: { address: string }
) => {
  const res = await client.getContributionContracts({ address });
  const contract = contributionContractResponseSchema
    .parse(res.data)
    .contracts.find((contract) => contract.address.toLowerCase() === address.toLowerCase());
  return { ...res, data: { contract: contract ?? null } };
};

getContributionContract.fnName = 'getContributionContract';
