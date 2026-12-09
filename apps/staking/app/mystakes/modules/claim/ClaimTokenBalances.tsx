'use client';

import type { ClaimDict } from '@/app/mystakes/modules/ClaimTokensModule';
import useRelativeTime from '@/hooks/useRelativeTime';
import { DYNAMIC_MODULE } from '@/lib/constants';
import { useFormatDate } from '@/lib/locale-client';
import { claimCap, claimPayout } from '@/lib/network-balances';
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
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Address, Hash } from 'viem';

/** The rows listed before the others fold behind a "N other tokens" row. */
const LISTED_TOKENS = 2;

type Balance = { token: Address; amount: bigint };
/** Whether anything of a token is still owed, and whether a claim pays some of it now. */
type TokenState = { owed: boolean; now: boolean };

/** The chain reads a token's row is drawn from. */
function useClaimRowReads(address: Address, token: Address) {
  const info = useTokenInfo(token);
  const { claimed, refetch: refetchClaimed } = useRecipientBalances({ address, token });
  const {
    claimThreshold,
    currentClaimTotal,
    claimCycle,
    cycleEndsAt,
    refetch: refetchLimit,
  } = useClaimCycleDetails({ token, enabled: true });
  const { free, refetch: refetchFree } = useFreeRewardFunds({ token, enabled: true });
  const refetch = () => Promise.allSettled([refetchClaimed(), refetchLimit(), refetchFree()]);
  return {
    info,
    claimed,
    claimThreshold,
    currentClaimTotal,
    claimCycle,
    cycleEndsAt,
    free,
    refetch,
  };
}

/**
 * What a token's claim pays now, against what is owed of what the network signed; undefined until the
 * reads are back.
 */
function claimNow(
  { claimed, claimThreshold, currentClaimTotal, free }: ReturnType<typeof useClaimRowReads>,
  signedAmount: bigint
) {
  if (claimed === undefined) return undefined;
  const limits = { limit: claimThreshold, claimedThisCycle: currentClaimTotal, freeFunds: free };
  const owed = signedAmount > claimed ? signedAmount - claimed : 0n;
  const payout = claimPayout({ owed, ...limits });
  return { owed, payout, now: payout ?? owed, limits };
}

/**
 * A token's reads, kept by every token whether its row is drawn or folded. A folded row is read ahead so
 * the section opens to its full height: a row draws nothing until its reads are back, and the opening
 * animation's height is measured once, as it starts. After the claim `refreshFor` (a claim moves the
 * balances, the cycle's total and the contract's funds), they are read again and `onRead` says so.
 */
function TokenReads({
  address,
  token,
  signedAmount,
  refreshFor,
  onRead,
  onAmounts,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  refreshFor?: Hash;
  onRead: (token: Address, claim: Hash) => void;
  onAmounts: (token: Address, amounts: TokenState) => void;
}) {
  const reads = useClaimRowReads(address, token);
  const amounts = claimNow(reads, signedAmount);
  const owed = amounts ? amounts.owed > 0n : undefined;
  const now = amounts ? amounts.now > 0n : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per claim
  useEffect(() => {
    if (refreshFor) void reads.refetch().then(() => onRead(token, refreshFor));
  }, [refreshFor]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each new amount
  useEffect(() => {
    if (owed !== undefined && now !== undefined) onAmounts(token, { owed, now });
  }, [owed, now]);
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
  onClaim,
  disabled,
  dictionary,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  onClaim?: (token: Address) => void;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  const reads = useClaimRowReads(address, token);
  const { info, claimCycle, cycleEndsAt } = reads;
  const amounts = claimNow(reads, signedAmount);
  if (!amounts || amounts.owed === 0n) return null;
  const { owed, payout, now, limits } = amounts;
  const format = (amount: bigint) =>
    info ? formatBigIntTokenValue(amount, info.decimals, DYNAMIC_MODULE.ROUNDED_DECIMALS) : '…';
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
          cycleEndsAt={cycleEndsAt}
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
  cycleEndsAt,
  dictionary,
}: {
  amount: string;
  cap: 'limit' | 'funds' | null;
  claimCycle?: bigint;
  cycleEndsAt?: Date;
  dictionary: ClaimDict;
}) {
  const resetsAt = cap === 'limit' ? (cycleEndsAt ?? null) : null;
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
 * button for its token alone; a token with nothing owed has no row. After the claim `refreshFor`, every
 * token is read again, then `onRefreshed`.
 * `onClaimableNow` says whether any token pays something now, once every token is read.
 */
export function ClaimTokenRows({
  address,
  balances,
  refreshFor,
  onRefreshed,
  onClaimableNow,
  onClaim,
  disabled,
  dictionary,
}: {
  address: Address;
  balances: Array<Balance>;
  refreshFor?: Hash;
  onRefreshed: (claim: Hash) => void;
  onClaimableNow: (claimable: boolean) => void;
  onClaim?: (token: Address) => void;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  const [states, setStates] = useState<Record<Address, TokenState>>({});
  const onAmounts = (token: Address, state: TokenState) =>
    setStates((known) =>
      known[token]?.owed === state.owed && known[token]?.now === state.now
        ? known
        : { ...known, [token]: state }
    );
  const allKnown = balances.every(({ token }) => token in states);
  const anyNow = balances.some(({ token }) => states[token]?.now);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each change
  useEffect(() => {
    if (allKnown) onClaimableNow(anyNow);
  }, [allKnown, anyNow]);
  const read = useRef<{ claim?: Hash; tokens: Set<Address> }>({ tokens: new Set() });
  const onRead = (token: Address, claim: Hash) => {
    if (read.current.claim !== claim) read.current = { claim, tokens: new Set() };
    read.current.tokens.add(token);
    if (read.current.tokens.size === balances.length) onRefreshed(claim);
  };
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
  // A token with nothing owed, now or later, takes no place; one not read yet keeps its place, so the
  // fold is measured with it.
  const shown = ordered.filter(({ token }) => states[token]?.owed !== false);
  const others = shown.length - LISTED_TOKENS;
  const row = ({ token, amount }: Balance) => (
    <ClaimTokenRow
      key={token}
      address={address}
      token={token}
      signedAmount={amount}
      onClaim={onClaim}
      disabled={disabled}
      dictionary={dictionary}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      {shown.slice(0, LISTED_TOKENS).map(row)}
      {ordered.map(({ token, amount }) => (
        <TokenReads
          key={token}
          address={address}
          token={token}
          signedAmount={amount}
          refreshFor={refreshFor}
          onRead={onRead}
          onAmounts={onAmounts}
        />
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
              {shown.slice(LISTED_TOKENS).map(row)}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      ) : null}
    </div>
  );
}
