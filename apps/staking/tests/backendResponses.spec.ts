import { contributionContractResponseSchema, stakesResponseSchema } from '@session/staking-api-js/schema';

const network = {
  active_node_count: 1,
  block_hash: 'ab',
  block_height: 2,
  block_timestamp: 3,
  hard_fork: 22,
  immutable_block_hash: 'cd',
  immutable_block_height: 1,
  max_stakers: 10,
  median_operator_fee: 0,
  min_operator_contribution: 6_250_000_000_000,
  nettype: 'mainnet',
  node_count: 1,
  pulse_target_timestamp: 4,
  staking_requirement: 25_000_000_000_000,
  version: '11.0.0',
};

// Backends deployed before the field was dropped still send it: it must neither be required nor kept.
const addedBlsKeys = { added_bls_keys: { ['ab'.repeat(64)]: 1 } };

describe('the stakes answer', () => {
  const answer = { network, t: 0, contracts: [], stakes: [], vesting: [] };

  it('parses without added_bls_keys', () => {
    expect(stakesResponseSchema.parse(answer).stakes).toEqual([]);
  });

  it('drops added_bls_keys from a backend that still sends it', () => {
    expect(stakesResponseSchema.parse({ ...answer, ...addedBlsKeys })).not.toHaveProperty('added_bls_keys');
  });
});

describe('the contribution contract list', () => {
  const answer = { network, t: 0, contracts: [] };

  it('parses without added_bls_keys', () => {
    expect(contributionContractResponseSchema.parse(answer).contracts).toEqual([]);
  });

  it('drops added_bls_keys from a backend that still sends it', () => {
    expect(contributionContractResponseSchema.parse({ ...answer, ...addedBlsKeys })).not.toHaveProperty(
      'added_bls_keys'
    );
  });
});
