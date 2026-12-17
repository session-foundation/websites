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
import { Button } from '@session/ui/ui/button';
import { formatBigIntTokenValue } from '@session/util-crypto/maths';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { Address, Hash } from 'viem';

type Balance = { token: Address; amount: bigint };

/** Whether a claim pays some of a token now, only later, or the token has nothing owed. */
type RowState = 'now' | 'later' | 'none';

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
 * reads, its claim limit's included, are back.
 */
function claimNow(
  { claimed, claimThreshold, currentClaimTotal, free }: ReturnType<typeof useClaimRowReads>,
  signedAmount: bigint
) {
  if (claimed === undefined) return undefined;
  const limits = { limit: claimThreshold, claimedThisCycle: currentClaimTotal, freeFunds: free };
  const owed = signedAmount > claimed ? signedAmount - claimed : 0n;
  const payout = claimPayout({ owed, ...limits });
  if (payout === undefined) return undefined;
  return { owed, payout, now: payout, limits };
}

function rowState(amounts: ReturnType<typeof claimNow>): RowState | undefined {
  if (!amounts) return undefined;
  if (amounts.owed === 0n) return 'none';
  return amounts.now > 0n ? 'now' : 'later';
}

/**
 * One token of the claim. Paying some of it now: that amount, a Claim button for it alone, and a note
 * for the part held back, and why. Paying none of it now: what is owed, and when it can be claimed.
 * Nothing for a token the network signed no more of than was claimed. `onState` says which, with what
 * it pays now. After the
 * claim `refreshFor` (a claim moves the balances, the cycle's total and the contract's funds), it is
 * read again and `onRead` says so.
 */
function ClaimTokenRow({
  address,
  token,
  signedAmount,
  refreshFor,
  onRead,
  onState,
  onClaim,
  disabled,
  dictionary,
}: {
  address: Address;
  token: Address;
  signedAmount: bigint;
  refreshFor?: Hash;
  onRead: (token: Address, claim: Hash) => void;
  onState: (token: Address, state: RowState, now: bigint) => void;
  onClaim?: (token: Address) => void;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  const reads = useClaimRowReads(address, token);
  const amounts = claimNow(reads, signedAmount);
  const state = rowState(amounts);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per claim
  useEffect(() => {
    if (refreshFor) void reads.refetch().then(() => onRead(token, refreshFor));
  }, [refreshFor]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each new state
  useEffect(() => {
    if (state) onState(token, state, amounts?.now ?? 0n);
  }, [state, amounts?.now]);
  const { info, claimCycle, cycleEndsAt } = reads;
  if (!amounts || state === 'none') return null;
  const { owed, payout, now, limits } = amounts;
  const format = (amount: bigint) =>
    info ? formatBigIntTokenValue(amount, info.decimals, DYNAMIC_MODULE.ROUNDED_DECIMALS) : '…';
  const cap = claimCap({ owed, ...limits }) ?? 'limit';
  if (state === 'later') {
    return (
      <Row token={token} symbol={info?.symbol} amount={format(owed)} dim>
        <RestNote
          cap={cap}
          claimCycle={claimCycle}
          cycleEndsAt={cycleEndsAt}
          dictionary={dictionary}
        />
      </Row>
    );
  }
  return (
    <Row
      token={token}
      symbol={info?.symbol}
      amount={format(now)}
      button={
        onClaim ? (
          <Button
            type="button"
            variant="outline"
            rounded="md"
            size="sm"
            disabled={disabled}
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
      {payout < owed ? (
        <RestNote
          amount={format(owed - payout)}
          cap={cap}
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
 * When what a token's claim holds back can be claimed: once its claim limit resets with the next claim
 * cycle, or once the contract holds the funds. With `amount`, the part held back of a token that pays
 * some now; without it, all of a token that pays nothing now, whose row shows the amount.
 */
function RestNote({
  amount,
  cap,
  claimCycle,
  cycleEndsAt,
  dictionary,
}: {
  amount?: string;
  cap: 'limit' | 'funds' | null;
  claimCycle?: bigint;
  cycleEndsAt?: Date;
  dictionary: ClaimDict;
}) {
  const resetsAt = cap === 'limit' ? (cycleEndsAt ?? null) : null;
  const relative = useRelativeTime(resetsAt, { addSuffix: true });
  const time = useFormatDate(resetsAt, { timeStyle: 'short' });
  const text = () => {
    if (resetsAt) {
      const when = { time: time ?? '', relative: relative ?? '', hours: Number(claimCycle) / 3600 };
      return amount !== undefined
        ? dictionary('dialog.rowRestLimit', { amount, ...when })
        : dictionary('dialog.rowLaterLimit', when);
    }
    if (cap === 'funds') {
      return amount !== undefined
        ? dictionary('dialog.rowRestFunds', { amount })
        : dictionary('dialog.rowLaterFunds');
    }
    return amount !== undefined ? dictionary('dialog.rowRest', { amount }) : null;
  };
  return <span className="block text-start text-sm">{text()}</span>;
}

/**
 * The claim's tokens, a row each: under "Claimable Now" those a claim pays some of now, under "Later"
 * those it pays none of now; in each, the new token first, then SESH, then the others. A heading with no
 * rows is not shown, and a token with nothing owed has no row. `onClaim` gives each row paying now a
 * Claim button for its token alone. After the claim `refreshFor`, every token is read again, then
 * `onRefreshed`. Once every token is read, `onClaimableNow` gives what a claim of all would pay now, in
 * the rows' order.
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
  onClaimableNow: (now: Array<Balance>) => void;
  onClaim?: (token: Address) => void;
  disabled: boolean;
  dictionary: ClaimDict;
}) {
  const [rows, setRows] = useState<Record<Address, { state: RowState; now: bigint }>>({});
  const onState = (token: Address, state: RowState, now: bigint) =>
    setRows((known) =>
      known[token]?.state === state && known[token]?.now === now
        ? known
        : { ...known, [token]: { state, now } }
    );
  const states = Object.fromEntries(
    Object.entries(rows).map(([token, { state }]) => [token, state])
  ) as Record<Address, RowState>;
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
  const row = ({ token, amount }: Balance) => (
    <ClaimTokenRow
      key={token}
      address={address}
      token={token}
      signedAmount={amount}
      refreshFor={refreshFor}
      onRead={onRead}
      onState={onState}
      onClaim={onClaim}
      disabled={disabled}
      dictionary={dictionary}
    />
  );
  const inState = (state?: RowState) => ordered.filter(({ token }) => states[token] === state);
  const now = inState('now');
  const allKnown = balances.every(({ token }) => token in states);
  const claimableNow = now.map(({ token }) => ({ token, amount: rows[token]?.now ?? 0n }));
  const claimableNowKey = claimableNow.map(({ token, amount }) => `${token}:${amount}`).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: on each change of what pays now
  useEffect(() => {
    if (allKnown) onClaimableNow(claimableNow);
  }, [allKnown, claimableNowKey]);
  const later = inState('later');
  const nothingLeft = allKnown && !now.length && !later.length;
  const heading = (key: string, text: string) => (
    <span key={key} className="text-sm [&:not(:first-child)]:mt-2">
      {text}
    </span>
  );
  // One list, keyed by token, so a row moving between the headings keeps its state.
  return (
    <div className="flex flex-col gap-2">
      {nothingLeft ? heading('none', dictionary('dialog.nothingLeft')) : null}
      {now.length || (!later.length && !nothingLeft)
        ? heading('now', dictionary('dialog.amountClaimable'))
        : null}
      {now.map(row)}
      {later.length ? heading('later', dictionary('dialog.later')) : null}
      {later.map(row)}
      {ordered.filter(({ token }) => states[token] !== 'now' && states[token] !== 'later').map(row)}
    </div>
  );
}
