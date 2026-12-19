import type { SessionStakingClient } from '@session/staking-api-js/client';

export const getBlockRewards = (client: SessionStakingClient) => client.getBlockRewards();

getBlockRewards.fnName = 'getBlockRewards';
