import type { Address } from 'viem';
import { arbitrum, arbitrumSepolia, mainnet } from 'viem/chains';
import type { ContractWithAbiName } from './abis';
import { localDevnet, sessionDevnet } from './chains';

const contracts = [
  'RewardRatePool',
  'Token',
  'ServiceNodeRewards',
  'ServiceNodeContributionFactory',
  'ServiceNodeContribution',
  'ServiceNodeContributionFactoryLegacy',
  'ServiceNodeContributionLegacy',
  'TokenVestingStaking',
] as const satisfies Array<ContractWithAbiName>;
export type ContractName = (typeof contracts)[number];

const ethChainId = mainnet.id;
const arbitrumChainId = arbitrum.id;
const arbitrumSepoliaChainId = arbitrumSepolia.id;
const devnetChainId = sessionDevnet.id;
const localDevnetChainId = localDevnet.id;

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
/** The local devnet's deployment, which changes with the run: set at build time. */
const localDevnetAddress = (address: string | undefined) => (address ?? ZERO_ADDRESS) as Address;

export type ChainId =
  | typeof ethChainId
  | typeof arbitrumChainId
  | typeof arbitrumSepoliaChainId
  | typeof devnetChainId
  | typeof localDevnetChainId;

export const isValidChainId = (chainId?: number | undefined): chainId is ChainId =>
  chainId === arbitrumChainId ||
  chainId === arbitrumSepoliaChainId ||
  chainId === devnetChainId ||
  chainId === localDevnetChainId ||
  chainId === ethChainId;

const factoryAddresses: Record<ChainId, Address> = {
  [arbitrumChainId]: '0x8129bE2D5eF7ACd39483C19F28DE86b7EF19DBCA',
  /** @deprecated - The contract is not deployed on eth mainnet */
  [ethChainId]: '0x0000000000000000000000000000000000000000',
  [arbitrumSepoliaChainId]: '0x36Ee2Da54a7E727cC996A441826BBEdda6336B71',
  [devnetChainId]: '0xce1D609BCc229490DC8716CAccA3106345bcA528',
  [localDevnetChainId]: localDevnetAddress(
    process.env.NEXT_PUBLIC_LOCAL_DEVNET_SERVICE_NODE_CONTRIBUTION_FACTORY_ADDRESS
  ),
};

export const addresses: Record<ContractName, Record<ChainId, Address>> = {
  Token: {
    [arbitrumChainId]: '0x10Ea9E5303670331Bdddfa66A4cEA47dae4fcF3b',
    [ethChainId]: '0x10Ea9E5303670331Bdddfa66A4cEA47dae4fcF3b',
    [arbitrumSepoliaChainId]: '0x7D7fD4E91834A96cD9Fb2369E7f4EB72383bbdEd',
    [devnetChainId]: '0x42C2E650D8DBc8B04756417be2445EaD4185EDE5',
    [localDevnetChainId]: localDevnetAddress(process.env.NEXT_PUBLIC_LOCAL_DEVNET_TOKEN_ADDRESS),
  },
  ServiceNodeRewards: {
    [arbitrumChainId]: '0xC2B9fC251aC068763EbDfdecc792E3352E351c00',
    /** @deprecated - The contract is not deployed on eth mainnet */
    [ethChainId]: '0x0000000000000000000000000000000000000000',
    [arbitrumSepoliaChainId]: '0x9d8aB00880CBBdc2Dcd29C179779469A82E7be35',
    [devnetChainId]: '0x55b22c8BF44D210c0eea7b5D3ED857AAE5D62BD0',
    [localDevnetChainId]: localDevnetAddress(
      process.env.NEXT_PUBLIC_LOCAL_DEVNET_SERVICE_NODE_REWARDS_ADDRESS
    ),
  },
  RewardRatePool: {
    [arbitrumChainId]: '0x11f040E89dFAbBA9070FFE6145E914AC68DbFea0',
    /** @deprecated - The contract is not deployed on eth mainnet */
    [ethChainId]: '0x0000000000000000000000000000000000000000',
    [arbitrumSepoliaChainId]: '0xaAD853fE7091728dac0DAa7b69990ee68abFC636',
    [devnetChainId]: '0x3512e123A801030Fc3715d4C02F4f37C2E40fb28',
    [localDevnetChainId]: localDevnetAddress(
      process.env.NEXT_PUBLIC_LOCAL_DEVNET_REWARD_RATE_POOL_ADDRESS
    ),
  },
  ServiceNodeContributionFactory: factoryAddresses,
  /** The factory is upgraded in place: before the upgrade the same proxy has this ABI. */
  ServiceNodeContributionFactoryLegacy: factoryAddresses,
  ServiceNodeContribution: {
    [arbitrumChainId]: '0x0000000000000000000000000000000000000000',
    [ethChainId]: '0x0000000000000000000000000000000000000000',
    [arbitrumSepoliaChainId]: '0x0000000000000000000000000000000000000000',
    [devnetChainId]: ZERO_ADDRESS,
    [localDevnetChainId]: ZERO_ADDRESS,
  },
  ServiceNodeContributionLegacy: {
    [arbitrumChainId]: ZERO_ADDRESS,
    [ethChainId]: ZERO_ADDRESS,
    [arbitrumSepoliaChainId]: ZERO_ADDRESS,
    [devnetChainId]: ZERO_ADDRESS,
    [localDevnetChainId]: ZERO_ADDRESS,
  },
  TokenVestingStaking: {
    [arbitrumChainId]: '0x0000000000000000000000000000000000000000',
    [ethChainId]: '0x0000000000000000000000000000000000000000',
    [arbitrumSepoliaChainId]: '0x0000000000000000000000000000000000000000',
    [devnetChainId]: ZERO_ADDRESS,
    [localDevnetChainId]: ZERO_ADDRESS,
  },
} as const;

export enum TOKEN {
  DECIMALS = 9,
  SYMBOL = 'SESH',
}

export const SENT_DECIMALS = 9;
export const SENT_SYMBOL = 'SESH';
