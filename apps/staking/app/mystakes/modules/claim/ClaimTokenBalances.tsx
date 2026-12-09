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
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@session/ui/ui/accordion';
import { Button } from '@session/ui/ui/button';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { type ReactNode, useEffect, useMemo } from 'react';
import type { Address } from 'viem';

/** The rows listed before the others fold behind a "N other tokens" row. */
const LISTED_TOKENS = 2;

type Balance = { token: Address; amount: bigint };

/** The chain reads a token's row is drawn from. */
function useClaimRowReads(address: Address, token: Address) {
  const info = useTokenInfo(token);
  const { claimed, refetch: refetchClaimed } = useRecipientBalances({ address, token });
  const {
    claimThreshold,
    currentClaimTotal,
    claimCycle,
    refetch: refetchLimit,
  } = useClaimCycleDetails({ token, enabled: true });
  const { free, refetch: refetchFree } = useFreeRewardFunds({ token, enabled: true });
  const refetch = () => Promise.allSettled([refetchClaimed(), refetchLimit(), refetchFree()]);
  return { info, claimed, claimThreshold, currentClaimTotal, claimCycle, free, refetch };
}

/**
 * Reads a folded row's data ahead, so the section opens to its full height: a row draws nothing until its
 * reads are back, and the opening animation's height is measured once, as it starts.
 */
function PrefetchRow({ address, token }: { address: Address; token: Address }) {
  useClaimRowReads(address, token);
  return null;
}

/**
 * One token of the claim: what the claim pays of it now, a Claim button for it alone, and a note for the
 * part held back, and why. Nothing for a token the network signed no more of than was claimed.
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
  const { info, claimed, claimThreshold, currentClaimTotal, claimCycle, free, refetch } =
    useClaimRowReads(address, token);
  // A claim moves the balances, the cycle's total and the contract's funds.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refetch once the claim is through
  useEffect(() => {
    if (claimDone) void refetch();
  }, [claimDone]);

  if (claimed === undefined) return null;
  const limits = { limit: claimThreshold, claimedThisCycle: currentClaimTotal, freeFunds: free };
  const format = (amount: bigint) =>
    info ? formatBigIntTokenValue(amount, info.decimals, DYNAMIC_MODULE.ROUNDED_DECIMALS) : '…';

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
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-xl bg-[#121d1a] px-3.5 py-3"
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
  amount,
  cap,
  claimCycle,
  dictionary,
}: {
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
          ? dictionary('dialog.rowRestLimit', {
              amount,
              time: time ?? '',
              relative: relative ?? '',
              hours: Number(claimCycle) / 3600,
            })
          : cap === 'funds'
            ? dictionary('dialog.rowRestFunds', { amount })
            : dictionary('dialog.rowRest', { amount })}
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
    <div className="flex flex-col gap-2">
      {ordered.slice(0, LISTED_TOKENS).map(row)}
      {ordered.slice(LISTED_TOKENS).map(({ token }) => (
        <PrefetchRow key={token} address={address} token={token} />
      ))}
      {others > 0 ? (
        <Accordion type="single" collapsible>
          <AccordionItem value="other-tokens" hideDivider>
            <AccordionTrigger
              className="px-3.5 py-2 font-normal text-sm"
              data-testid={ButtonDataTestId.Claim_Tokens_Others}
            >
              {dictionary('dialog.otherTokens', { count: others })}
            </AccordionTrigger>
            <AccordionContent className="ms-3 flex flex-col gap-2 pb-0">
              {ordered.slice(LISTED_TOKENS).map(row)}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}
    </div>
  );
}
