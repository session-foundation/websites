'use client';

import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import { TokenAmountText } from '@/components/TokenAmounts';
import { DYNAMIC_MODULE } from '@/lib/constants';
import { claimPayout } from '@/lib/network-balances';
import {
  useClaimCycleDetails,
  useFreeRewardFunds,
  useRecipientBalances,
} from '@session/contracts/hooks/ServiceNodeRewards';
import { useEffect } from 'react';
import type { Address } from 'viem';

function ClaimTokenBalance({
  address,
  token,
  signedAmount,
  claimed: claimDone,
  dictionary,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  claimed: boolean;
  dictionary: ClaimDict;
}) {
  const { claimed, rewards, refetch } = useRecipientBalances({ address, token });
  const { claimThreshold, currentClaimTotal } = useClaimCycleDetails({ token, enabled: true });
  const { free } = useFreeRewardFunds({ token, enabled: true });

  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch once the claim is through
  useEffect(() => {
    if (claimDone) void refetch();
  }, [claimDone]);

  if (claimed === undefined) return null;

  if (claimDone) {
    const left = rewards !== undefined && rewards > claimed ? rewards - claimed : 0n;
    return left > 0n ? (
      <span className="text-sm text-warning">
        {dictionary.rich('dialog.leftToClaim', {
          amount: () => (
            <TokenAmountText
              token={token}
              amount={left}
              decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS}
            />
          ),
        })}
      </span>
    ) : null;
  }

  const owed = signedAmount > claimed ? signedAmount - claimed : 0n;
  if (owed === 0n) return null;
  const payout = claimPayout({
    owed,
    limit: claimThreshold,
    claimedThisCycle: currentClaimTotal,
    freeFunds: free,
  });

  return (
    <span className="flex flex-col items-end">
      <TokenAmountText token={token} amount={owed} decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS} />
      {payout !== undefined && payout < owed ? (
        <span className="text-sm text-warning">
          {dictionary.rich('dialog.partialClaim', {
            amount: () => (
              <TokenAmountText
                token={token}
                amount={payout}
                decimals={DYNAMIC_MODULE.ROUNDED_DECIMALS}
              />
            ),
          })}
        </span>
      ) : null}
    </span>
  );
}

/** What the claim pays in each token the network signed, and, once it is through, what is left. */
export function ClaimTokenBalances({
  address,
  balances,
  claimed,
  dictionary,
}: {
  address: Address;
  balances: Array<{ token: Address; amount: bigint }>;
  claimed: boolean;
  dictionary: ClaimDict;
}) {
  return (
    <span className="flex flex-col items-end gap-1">
      {balances.map(({ token, amount }) => (
        <ClaimTokenBalance
          key={token}
          address={address}
          token={token}
          signedAmount={amount}
          claimed={claimed}
          dictionary={dictionary}
        />
      ))}
    </span>
  );
}
