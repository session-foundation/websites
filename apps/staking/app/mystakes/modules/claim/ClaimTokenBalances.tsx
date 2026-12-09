'use client';

import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import useRelativeTime from '@/hooks/useRelativeTime';
import { DYNAMIC_MODULE } from '@/lib/constants';
import { useFormatDate } from '@/lib/locale-client';
import { claimCap, claimPayout, nextClaimCycleStart } from '@/lib/network-balances';
import { ButtonDataTestId } from '@/testing/data-test-ids';
import {
  useClaimCycleDetails,
  useFreeRewardFunds,
  useRecipientBalances,
} from '@session/contracts/hooks/ServiceNodeRewards';
import { useStakingTokens, useTokenInfo } from '@session/contracts/hooks/StakingTokens';
import { ClockIcon } from '@session/ui/icons/ClockIcon';
import { WalletIcon } from '@session/ui/icons/WalletIcon';
import { Button } from '@session/ui/ui/button';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import type { Address } from 'viem';

/** The rows listed before the others fold behind a "N other tokens" row. */
const LISTED_TOKENS = 2;

type Balance = { token: Address; amount: bigint };

/**
 * One token of the claim: what the claim pays of it now, a Claim button for it alone, and a note for the
 * part held back, and why. Once the claim is through, what is still to claim. Nothing for a token the
 * network signed no more of than was claimed.
 */
function ClaimTokenRow({
  address,
  token,
  signedAmount,
  claimed: claimDone,
  onClaim,
  disabled,
  dictionary,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  claimed: boolean;
  onClaim?: (token: Address) => void;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  const info = useTokenInfo(token);
  const { claimed, rewards, refetch } = useRecipientBalances({ address, token });
  const {
    claimThreshold,
    currentClaimTotal,
    claimCycle,
    refetch: refetchLimit,
  } = useClaimCycleDetails({ token, enabled: true });
  const { free, refetch: refetchFree } = useFreeRewardFunds({ token, enabled: true });
  // The claim moved the balances, the cycle's total and the contract's funds: what is left, and why,
  // is only known from reads made after it.
  const [isRefreshed, setIsRefreshed] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch once the claim is through
  useEffect(() => {
    if (!claimDone) return;
    void Promise.allSettled([refetch(), refetchLimit(), refetchFree()]).then(() =>
      setIsRefreshed(true)
    );
  }, [claimDone]);

  if (claimed === undefined) return null;
  const limits = { limit: claimThreshold, claimedThisCycle: currentClaimTotal, freeFunds: free };
  const format = (amount: bigint) =>
    info ? formatBigIntTokenValue(amount, info.decimals, DYNAMIC_MODULE.ROUNDED_DECIMALS) : '…';

  if (claimDone) {
    if (!isRefreshed) return null;
    const left = rewards !== undefined && rewards > claimed ? rewards - claimed : 0n;
    if (left === 0n) return null;
    return (
      <Row token={token} symbol={info?.symbol}>
        <RestNote
          message="rowLeft"
          amount={format(left)}
          cap={claimCap({ owed: left, ...limits })}
          claimCycle={claimCycle}
          dictionary={dictionary}
        />
      </Row>
    );
  }

  const owed = signedAmount > claimed ? signedAmount - claimed : 0n;
  if (owed === 0n) return null;
  const payout = claimPayout({ owed, ...limits });
  const now = payout ?? owed;
  return (
    <Row
      token={token}
      symbol={info?.symbol}
      amount={format(now)}
      dim={now === 0n}
      button={
        onClaim ? (
          <Button
            type="button"
            variant="outline"
            rounded="md"
            size="sm"
            disabled={disabled || now === 0n}
            aria-label={dictionary('dialog.buttons.submitTokenAria', {
              tokenSymbol: info?.symbol ?? '',
            })}
            data-testid={ButtonDataTestId.Claim_Token_Submit}
            data-token={token}
            onClick={() => onClaim(token)}
          >
            {dictionary('dialog.buttons.submitToken')}
          </Button>
        ) : null
      }
    >
      {payout !== undefined && payout < owed ? (
        <RestNote
          message="rowRest"
          amount={format(owed - payout)}
          cap={claimCap({ owed, ...limits }) ?? 'limit'}
          claimCycle={claimCycle}
          dictionary={dictionary}
        />
      ) : null}
    </Row>
  );
}

function Row({
  token,
  symbol,
  amount,
  dim,
  button,
  children,
}: {
  token: Address;
  symbol?: string;
  amount?: string;
  dim?: boolean;
  button?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-[rgba(255,255,255,0.1)] border-t py-3"
      data-token={token}
    >
      <span className="inline-flex items-baseline gap-1.5 tabular-nums">
        {amount !== undefined ? (
          <span className={dim ? 'text-lg text-session-text' : 'font-semibold text-lg'}>
            {amount}
          </span>
        ) : null}
        <span className="text-session-text text-sm">{symbol}</span>
      </span>
      {button ?? <span />}
      {children ? <span className="col-span-2">{children}</span> : null}
    </div>
  );
}

/**
 * Why part of a token is held back and when it can be claimed: once its claim limit resets with the next
 * claim cycle, or once the contract holds the funds. With no known cap it gives the amount alone.
 */
function RestNote({
  message,
  amount,
  cap,
  claimCycle,
  dictionary,
}: {
  message: 'rowRest' | 'rowLeft';
  amount: string;
  cap: 'limit' | 'funds' | null;
  claimCycle?: bigint;
  dictionary: ClaimDict;
}) {
  const resetsAt = useMemo(
    () =>
      cap === 'limit' && claimCycle
        ? new Date(nextClaimCycleStart(claimCycle, Math.trunc(Date.now() / 1000)))
        : null,
    [cap, claimCycle]
  );
  const relative = useRelativeTime(resetsAt, { addSuffix: true });
  const time = useFormatDate(resetsAt, { timeStyle: 'short' });
  const Icon = cap === 'funds' ? WalletIcon : ClockIcon;
  return (
    <span className="flex items-start gap-1.5 text-start text-sm">
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>
        {resetsAt
          ? dictionary(`dialog.${message}Limit`, {
              amount,
              time: time ?? '',
              relative: relative ?? '',
              hours: Number(claimCycle) / 3600,
            })
          : cap === 'funds'
            ? dictionary(`dialog.${message}Funds`, { amount })
            : dictionary(`dialog.${message}`, { amount })}
      </span>
    </span>
  );
}

/**
 * The claim's tokens, a row each: the new token first, then SESH, then the others, of which only the first
 * {@link LISTED_TOKENS} are listed until "N other tokens" opens them. `onClaim` gives each row a Claim
 * button for its token alone.
 */
export function ClaimTokenRows({
  address,
  balances,
  claimed,
  onClaim,
  disabled,
  dictionary,
}: {
  address: Address;
  balances: Array<Balance>;
  claimed: boolean;
  onClaim?: (token: Address) => void;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  const { sesh, newToken } = useStakingTokens();
  const [showOthers, setShowOthers] = useState(false);
  const ordered = useMemo(() => {
    const rank = ({ token }: Balance) => {
      const address = token.toLowerCase();
      if (address === newToken?.address.toLowerCase()) return 0;
      if (address === sesh?.address.toLowerCase()) return 1;
      return 2;
    };
    return [...balances].sort((a, b) => rank(a) - rank(b));
  }, [balances, sesh, newToken]);
  const others = ordered.length - LISTED_TOKENS;
  const row = ({ token, amount }: Balance) => (
    <ClaimTokenRow
      key={token}
      address={address}
      token={token}
      signedAmount={amount}
      claimed={claimed}
      onClaim={onClaim}
      disabled={disabled}
      dictionary={dictionary}
    />
  );
  return (
    <div className="flex flex-col border-[rgba(255,255,255,0.1)] border-b">
      {ordered.slice(0, LISTED_TOKENS).map(row)}
      {others > 0 ? (
        <>
          <div className="flex items-center justify-between border-[rgba(255,255,255,0.1)] border-t py-2">
            <span className="text-sm">{dictionary('dialog.otherTokens', { count: others })}</span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={showOthers}
              data-testid={ButtonDataTestId.Claim_Tokens_Others}
              onClick={() => setShowOthers((shown) => !shown)}
            >
              {dictionary(showOthers ? 'dialog.hide' : 'dialog.show')}
            </Button>
          </div>
          {showOthers ? (
            <div className="ms-3 border-[rgba(255,255,255,0.1)] border-s ps-3">
              {ordered.slice(LISTED_TOKENS).map(row)}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
