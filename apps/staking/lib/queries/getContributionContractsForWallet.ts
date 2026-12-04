import type { SessionStakingClient } from '@session/staking-api-js/client';
import { contributionContractsForWalletResponseSchema } from '@session/staking-api-js/schema';

/** The contribution contracts a wallet operates or contributes to. */
export const getContributionContractsForWallet = async (
  client: SessionStakingClient,
  { address }: { address: string }
) => {
  const res = await client.getContributionContractsForWallet({ address });
  res.data = contributionContractsForWalletResponseSchema.parse(res.data);
  return res;
};

getContributionContractsForWallet.fnName = 'getContributionContractsForWallet';
