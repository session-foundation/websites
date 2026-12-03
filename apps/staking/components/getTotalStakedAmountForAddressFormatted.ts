import { getTotalStakedAmountForAddress } from '@/components/getTotalStakedAmountForAddress';
import { type StakingToken, formatTokenBigInt } from '@session/contracts/hooks/StakingTokens';
import type {
  ContributionContractContributor,
  StakeContributor,
} from '@session/staking-api-js/schema';
import type { EthereumAddress } from '@session/util-crypto/keys';

/** What `address` staked, in `token`; undefined while the token is not known. */
export const getTotalStakedAmountForAddressFormatted = (
  contributors: Array<StakeContributor | ContributionContractContributor>,
  address: EthereumAddress | undefined,
  token: StakingToken | undefined
): string | undefined =>
  token
    ? formatTokenBigInt(
        address ? getTotalStakedAmountForAddress(contributors, address) : 0n,
        token,
        token.decimals
      )
    : undefined;
