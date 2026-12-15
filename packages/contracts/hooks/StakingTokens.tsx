'use client';

import type { Ed25519PublicKey } from '@session/util-crypto/keys';
import { useWallet } from '@session/wallet/hooks/useWallet';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { type Address, zeroAddress } from 'viem';
import { readContract } from 'wagmi/actions';
import { SENTAbi, ServiceNodeRewardsAbi } from '../abis';
import { SENT_DECIMALS, SENT_SYMBOL, addresses } from '../constants';
import { readIfImplemented } from '../optional-read';
import {
  STAKING_LANE,
  type StakingToken,
  formatTokenBigInt,
  seshContractRegistrableAt,
  stakingTokenFor,
} from '../staking-lanes';
import { encodeED25519PubKey } from '../util';
import {
  contributionContractTokenQuery,
  useContributionContractToken,
} from './ServiceNodeContribution';
import { useContractReadQuery } from './useContractReadQuery';
import { useStakingChainId } from './useStakingChainId';

export * from '../staking-lanes';

/**
 * The tokens a node can stake. Before the contract upgrade the rewards contract has no `newToken`, and
 * SESH is the only one. `isLoading` holds until every read has answered: a read that failed is not an
 * answer (`isError`), so no new token never means it couldn't be read.
 */
export function useStakingTokens() {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();

  const { data: seshRequirement, status: seshStatus } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'stakingRequirement',
    chainIdOverride: stakingChainId,
  });
  const { data: newTokenAddress, status: newTokenStatus } = useQuery({
    queryKey: ['stakingNewToken', stakingChainId],
    queryFn: () =>
      readIfImplemented(() =>
        readContract(config, {
          abi: ServiceNodeRewardsAbi,
          address: addresses.ServiceNodeRewards[stakingChainId],
          functionName: 'newToken',
          chainId: stakingChainId,
        })
      ),
  });
  const hasNewToken = !!newTokenAddress && newTokenAddress !== zeroAddress;
  const { data: newTokenRequirement, status: requirementStatus } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'newTokenStakingRequirement',
    chainIdOverride: stakingChainId,
    enabled: hasNewToken,
  });
  const { data: symbol, status: symbolStatus } = useContractReadQuery({
    contract: 'Token',
    functionName: 'symbol',
    chainIdOverride: stakingChainId,
    addressOverride: hasNewToken ? newTokenAddress : null,
    enabled: hasNewToken,
  });
  const { data: decimals, status: decimalsStatus } = useContractReadQuery({
    contract: 'Token',
    functionName: 'decimals',
    chainIdOverride: stakingChainId,
    addressOverride: hasNewToken ? newTokenAddress : null,
    enabled: hasNewToken,
  });

  return useMemo(() => {
    const sesh: StakingToken | undefined =
      seshRequirement !== undefined
        ? {
            lane: STAKING_LANE.SESH,
            address: addresses.Token[stakingChainId],
            symbol: SENT_SYMBOL,
            decimals: SENT_DECIMALS,
            requirement: seshRequirement,
          }
        : undefined;
    const newToken: StakingToken | undefined =
      hasNewToken &&
      newTokenRequirement !== undefined &&
      symbol !== undefined &&
      decimals !== undefined
        ? {
            lane: STAKING_LANE.NEW_TOKEN,
            address: newTokenAddress,
            symbol,
            decimals,
            requirement: newTokenRequirement,
          }
        : undefined;
    const statuses = [
      seshStatus,
      newTokenStatus,
      ...(hasNewToken ? [requirementStatus, symbolStatus, decimalsStatus] : []),
    ];
    return {
      sesh,
      newToken,
      isLoading: statuses.some((status) => status !== 'success'),
      isError: statuses.includes('error'),
    };
  }, [
    stakingChainId,
    seshRequirement,
    seshStatus,
    hasNewToken,
    newTokenAddress,
    newTokenStatus,
    newTokenRequirement,
    requirementStatus,
    symbol,
    symbolStatus,
    decimals,
    decimalsStatus,
  ]);
}

export type TokenInfo = { symbol: string; decimals: number };

function useTokenInfoQueries(tokens: Array<Address>) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  const sesh = addresses.Token[stakingChainId].toLowerCase();

  const results = useQueries({
    queries: tokens.map((token) => ({
      queryKey: ['tokenInfo', stakingChainId, token.toLowerCase()],
      queryFn: async (): Promise<TokenInfo> => {
        if (token.toLowerCase() === sesh) return { symbol: SENT_SYMBOL, decimals: SENT_DECIMALS };
        const read = <F extends 'symbol' | 'decimals'>(functionName: F) =>
          readContract(config, {
            abi: SENTAbi,
            address: token,
            functionName,
            chainId: stakingChainId,
          });
        const [symbol, decimals] = await Promise.all([read('symbol'), read('decimals')]);
        return { symbol, decimals };
      },
      staleTime: Number.POSITIVE_INFINITY,
    })),
  });
  return results;
}

/**
 * Each token's symbol and decimals, in the order of `tokens`: SESH's from its constants, any other
 * token's read from its contract. Undefined while a token's are loading, or if their read failed.
 */
export function useTokenInfos(tokens: Array<Address>): Array<TokenInfo | undefined> {
  return useTokenInfoQueries(tokens).map(({ data }) => data);
}

/**
 * {@link useTokenInfos}, and whether every read has answered or failed: a failed read leaves its token
 * without info for good, so waiting on it would wait forever.
 */
export function useTokenInfosSettled(tokens: Array<Address>) {
  const results = useTokenInfoQueries(tokens);
  return {
    infos: results.map(({ data }) => data),
    settled: results.every(({ status }) => status !== 'pending'),
  };
}

/** A token's symbol and decimals (see {@link useTokenInfos}). */
export function useTokenInfo(address?: Address | null) {
  return useTokenInfos(address ? [address] : [])[0];
}

/** The staking token at `address`: a node's `staking_token` (see {@link stakingTokenFor}). */
export function useStakingToken(address?: Address | null) {
  const tokens = useStakingTokens();
  return {
    token: stakingTokenFor(tokens, address),
    isLoading: tokens.isLoading,
    isError: tokens.isError,
  };
}

/** The staking token a contribution contract takes. */
export function useContractStakingToken(contractAddress?: Address | null) {
  const {
    token: address,
    isSettled,
    isError: isContractError,
  } = useContributionContractToken(contractAddress);
  const { token, isLoading, isError } = useStakingToken(address);
  return {
    token: isSettled ? token : undefined,
    isLoading: !isSettled || isLoading,
    isError: isContractError || isError,
  };
}

/**
 * The address of the token each of `contracts` takes, by the contract's lower-cased address: SESH's for
 * a contract from before the upgrade. A contract is absent until its read has answered.
 */
export function useContributionContractTokens(
  contracts: Array<Address>,
  { enabled = true }: { enabled?: boolean } = {}
) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  const seshAddress = addresses.Token[stakingChainId];

  const results = useQueries({
    queries: contracts.map((address) => ({
      ...contributionContractTokenQuery(config, stakingChainId, address),
      enabled,
    })),
  });

  const entries = contracts.flatMap((address, i) => {
    const token = results[i]?.data;
    return token === undefined ? [] : [[address.toLowerCase(), token ?? seshAddress] as const];
  });
  const key = entries.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new map only when its entries change
  return useMemo(() => new Map<string, Address>(entries), [key]);
}

/**
 * A node's grandfathering: it may stake SESH, rather than the new token, while `expiry` (seconds) has
 * not passed and only with `beneficiary` as the operator's beneficiary. No entry has a zero
 * beneficiary; a staked node's `expiry` is the uint64 maximum.
 */
export function useGrandfathered(
  nodePubKey: Ed25519PublicKey,
  { enabled }: { enabled?: boolean } = {}
) {
  const stakingChainId = useStakingChainId();
  const args = useMemo(() => [encodeED25519PubKey(nodePubKey).pubKey] as const, [nodePubKey]);

  const { data, status, refetch } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'grandfathered',
    args,
    chainIdOverride: stakingChainId,
    enabled,
  });

  return useMemo(() => {
    const [beneficiary, expiry] = data ?? [undefined, undefined];
    return {
      beneficiary: beneficiary && beneficiary !== zeroAddress ? beneficiary : undefined,
      expiry,
      status,
      refetch,
    };
  }, [data, status, refetch]);
}

/**
 * Which of `contracts` were deployed before the upgrade: their code has no `TOKEN()`. After the
 * upgrade such a contract can never register its node. Empty until the rewards contract has a new
 * token.
 */
export function useContractsFromBeforeUpgrade(contracts: Array<Address>) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  const { newToken } = useStakingTokens();

  const results = useQueries({
    queries: contracts.map((address) => ({
      ...contributionContractTokenQuery(config, stakingChainId, address),
      enabled: !!newToken,
    })),
  });

  // The cards make the same read, so its answer is cached before the upgrade too, when every
  // contract lacks `TOKEN()` and none is closed.
  const fromBefore = newToken
    ? contracts.filter((_, i) => results[i]?.data === null).map((address) => address.toLowerCase())
    : [];
  const key = fromBefore.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new set only when its members change
  return useMemo(() => new Set(fromBefore), [key]);
}

/**
 * How long a SESH node that left may come back in SESH, in seconds (21 days on mainnet). Read once
 * and kept: only the contract's owner changes it.
 */
export function useGrandfatherWindow({ enabled }: { enabled?: boolean } = {}) {
  const stakingChainId = useStakingChainId();
  const { data } = useContractReadQuery({
    contract: 'ServiceNodeRewards',
    functionName: 'grandfatherWindow',
    chainIdOverride: stakingChainId,
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
  });
  return data;
}

/** The connected wallet's balance of a staking token, raw and formatted in that token. */
export function useStakingTokenBalance(token?: StakingToken) {
  const { balance, status, refetch } = useTokenBalance(token?.address);
  return {
    value: balance,
    formatted: token && balance !== undefined ? formatTokenBigInt(balance, token) : undefined,
    status,
    refetch,
  };
}

const TOKEN_BALANCES_CHANGED = 'session:token-balances-changed';

/**
 * Tells every `useTokenBalance` read to read again, after a transaction that moved the wallet's tokens.
 * An event rather than a query invalidation: the app and wagmi can hold different react-query copies.
 */
export function announceTokenBalancesChanged() {
  window.dispatchEvent(new Event(TOKEN_BALANCES_CHANGED));
}

/**
 * `holder`'s balance of a staking token, the connected wallet's by default, read again on
 * `announceTokenBalancesChanged`.
 */
export function useTokenBalance(token?: Address, holder?: Address) {
  const { address: walletAddress } = useWallet();
  const address = holder ?? walletAddress;
  const stakingChainId = useStakingChainId();
  const { data, status, refetch } = useContractReadQuery({
    contract: 'Token',
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainIdOverride: stakingChainId,
    addressOverride: token ?? null,
    enabled: !!address && !!token,
  });
  const latestRefetch = useRef(refetch);
  latestRefetch.current = refetch;
  useEffect(() => {
    if (!address || !token) return;
    const readAgain = () => void latestRefetch.current();
    window.addEventListener(TOKEN_BALANCES_CHANGED, readAgain);
    return () => window.removeEventListener(TOKEN_BALANCES_CHANGED, readAgain);
  }, [address, token]);
  return { balance: data, status, refetch };
}

/**
 * The grandfathering entries of `pubkeys`, in order: undefined until read. One query per node, shared
 * by the hooks built on this one; `useGrandfathered` reads the same entry through its own cache.
 */
export function useGrandfatheredEntries(pubkeys: Array<string>, { enabled = true } = {}) {
  const { config } = useWallet();
  const stakingChainId = useStakingChainId();
  const results = useQueries({
    queries: pubkeys.map((pubkey) => ({
      queryKey: ['grandfathered', stakingChainId, pubkey],
      queryFn: () =>
        readContract(config, {
          abi: ServiceNodeRewardsAbi,
          address: addresses.ServiceNodeRewards[stakingChainId],
          functionName: 'grandfathered',
          args: [encodeED25519PubKey(pubkey).pubKey],
          chainId: stakingChainId,
        }),
      enabled,
    })),
  });
  return results.map(({ data }) => {
    if (!data) return undefined;
    const [beneficiary, expiry] = data;
    return { beneficiary: beneficiary !== zeroAddress ? beneficiary : undefined, expiry };
  });
}

/**
 * Which of `nodes` a SESH contract can no longer register (see `seshContractRegistrableAt`): such a
 * contract refunds every stake when it is finalized. Empty until the rewards contract has a new token.
 */
export function useNodesPastSeshWindow(
  nodes: Array<{ pubkey: string; beneficiary?: string | null }>
) {
  const { newToken } = useStakingTokens();
  const entries = useGrandfatheredEntries(
    nodes.map(({ pubkey }) => pubkey),
    { enabled: !!newToken }
  );

  const now = Math.trunc(Date.now() / 1000);
  const past = newToken
    ? nodes
        .filter(({ beneficiary }, i) => {
          const entry = entries[i];
          return !!entry && !seshContractRegistrableAt(entry, beneficiary, now);
        })
        .map(({ pubkey }) => pubkey)
    : [];
  const key = past.join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new set only when its members change
  return useMemo(() => new Set(past), [key]);
}
