import type { Address } from 'viem';
import { readIfImplemented } from './optional-read';

/**
 * The token a contribution contract takes, or `null` for one that takes SESH from before the upgrade.
 *
 * Contracts name the getter `TOKEN()`; builds of the upgraded contract that kept the old name answer
 * `SESH()` with whichever token they take, which a pre-upgrade contract answers with SESH itself.
 */
export async function readContributionContractToken(
  read: (functionName: 'TOKEN' | 'SESH') => Promise<Address>,
  seshAddress: Address
): Promise<Address | null> {
  // Both reads go out together: on a contract without TOKEN() the second would otherwise wait a round trip.
  const [token, legacy] = await Promise.allSettled([
    readIfImplemented(() => read('TOKEN')),
    readIfImplemented(() => read('SESH')),
  ]);
  if (token.status === 'rejected') throw token.reason;
  if (token.value) return token.value;
  if (legacy.status === 'rejected') throw legacy.reason;
  return legacy.value && legacy.value.toLowerCase() !== seshAddress.toLowerCase()
    ? legacy.value
    : null;
}
