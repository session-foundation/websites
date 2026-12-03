import { DEBUG_ASSERT } from '@session/util-js/assert';
import { isProduction as isProductionEnv } from '@session/util-js/env';

export const NEXT_PUBLIC_BACKEND_API_URL = process.env.NEXT_PUBLIC_BACKEND_API_URL!;
if (!NEXT_PUBLIC_BACKEND_API_URL) {
  throw new Error('NEXT_PUBLIC_BACKEND_API_URL is required');
}

export const NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID =
  process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID!;
if (!NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID) {
  throw new Error('NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID is required');
}

export const NEXT_PUBLIC_RPC_URL_ARB = process.env.NEXT_PUBLIC_RPC_URL_ARB;
export const NEXT_PUBLIC_RPC_BATCH_ARB = process.env.NEXT_PUBLIC_RPC_BATCH_ARB === 'true';
export const NEXT_PUBLIC_RPC_URL_ETH = process.env.NEXT_PUBLIC_RPC_URL_ETH;
export const NEXT_PUBLIC_RPC_BATCH_ETH = process.env.NEXT_PUBLIC_RPC_BATCH_ETH === 'true';

export const NEXT_PUBLIC_PRICE_TOKEN = process.env.NEXT_PUBLIC_PRICE_TOKEN!;
/** The new token's price id, as for NEXT_PUBLIC_PRICE_TOKEN: its price is offered once set. */
export const NEXT_PUBLIC_PRICE_TOKEN_NEW = process.env.NEXT_PUBLIC_PRICE_TOKEN_NEW;
if (!NEXT_PUBLIC_PRICE_TOKEN) {
  throw new Error('NEXT_PUBLIC_PRICE_TOKEN is required');
}

/** The token the landing headline names until the chain answers; unset, it is SESH. */
export const NEXT_PUBLIC_HOME_TOKEN_SYMBOL = process.env.NEXT_PUBLIC_HOME_TOKEN_SYMBOL || undefined;

/** `true` for the Session devnet (chain 1337), `local` for a local devnet (anvil, chain 31337). */
export const NEXT_PUBLIC_DEVNET_MODE = process.env.NEXT_PUBLIC_DEVNET;
export const NEXT_PUBLIC_DEVNET =
  NEXT_PUBLIC_DEVNET_MODE === 'true' || NEXT_PUBLIC_DEVNET_MODE === 'local';
export const NEXT_PUBLIC_RPC_URL_DEVNET = process.env.NEXT_PUBLIC_RPC_URL_DEVNET;

/** The devnet runs with the testnet's settings, on its own L2. */
export const NEXT_PUBLIC_TESTNET = process.env.NEXT_PUBLIC_TESTNET === 'true' || NEXT_PUBLIC_DEVNET;

/** Where to swap SESH for the new token: an outside service, not run by the Session Technology Foundation. */
export const NEXT_PUBLIC_NEW_TOKEN_SWAP_URL = process.env.NEXT_PUBLIC_NEW_TOKEN_SWAP_URL;

export const isProduction = isProductionEnv();

DEBUG_ASSERT(() => !isProductionEnv(), "APP_DEBUG can't be used with NEXT_PUBLIC_ENV prod!");
