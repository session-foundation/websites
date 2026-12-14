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
  const token = await readIfImplemented(() => read('TOKEN'));
  if (token) return token;
  const legacy = await readIfImplemented(() => read('SESH'));
  return legacy && legacy.toLowerCase() !== seshAddress.toLowerCase() ? legacy : null;
}
