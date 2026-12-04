import { defineChain } from 'viem';

/** The Session devnet's L2: a private geth chain standing in for Arbitrum. */
export const sessionDevnet = defineChain({
  id: 1337,
  name: 'Session Devnet',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['http://127.0.0.1:8545'] } },
  testnet: true,
});

/** A local devnet (oxen's `service_node_network.py`): anvil's chain, deployed fresh each run. */
export const localDevnet = defineChain({
  id: 31337,
  name: 'Local Devnet',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: ['http://127.0.0.1:8545'] } },
  testnet: true,
});
