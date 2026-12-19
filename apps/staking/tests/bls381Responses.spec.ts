import {
  blsExitSignatureResponseSchema,
  blsRewardsSignatureSchema,
  contributionContractResponseSchema,
  networkInfoSchema,
  registrationsResponseSchema,
} from '@session/staking-api-js/schema';

const network = {
  active_node_count: 1,
  block_hash: 'ab',
  block_height: 2,
  block_timestamp: 3,
  hard_fork: 23,
  immutable_block_hash: 'cd',
  immutable_block_height: 1,
  max_stakers: 10,
  median_operator_fee: 0,
  min_operator_contribution: 6_250_000_000_000,
  nettype: 'mainnet',
  node_count: 1,
  pulse_target_timestamp: 4,
  staking_requirement: 25_000_000_000_000,
  version: '12.0.0',
};

const ED25519 = 'cd'.repeat(32);
const SIGNATURE_BLS381 = 'ef'.repeat(192);

describe('the network info', () => {
  it('reads whether oxend has confirmed the switch to BLS12-381', () => {
    expect(networkInfoSchema.parse({ ...network, bls381_active: true }).bls381_active).toBe(true);
  });

  it('parses from a backend that does not report the switch', () => {
    expect(networkInfoSchema.parse(network).bls381_active).toBeUndefined();
  });
});

describe('a rewards signature after the switch to BLS12-381', () => {
  const signature = {
    balances: [
      { token: '0x0d8dc3494421f70a74767bd6bcdc187f141fa4c3', amount: '0x2e225278' },
      { token: '0xba8348828e7ba0b9b914c50cf8b81c2a539243f7', amount: '0x123de9ab152680c4709e' },
    ],
    height: 100,
    message: 'aa',
    signature: SIGNATURE_BLS381,
    aggregate_pubkey: 'bb'.repeat(96),
    non_signer_indices: [3, 7],
  };

  it('parses without msg_to_sign or amount, reading the hex balances in their order', () => {
    const parsed = blsRewardsSignatureSchema.parse(signature);
    expect(parsed.balances?.map(({ amount }) => amount)).toEqual([
      0x2e225278n,
      0x123de9ab152680c4709en,
    ]);
    expect(parsed.non_signer_indices).toEqual([3n, 7n]);
  });

  it('parses without the aggregate key, which no call takes', () => {
    const { aggregate_pubkey: _, ...withoutAggregate } = signature;
    expect(blsRewardsSignatureSchema.parse(withoutAggregate).signature).toBe(SIGNATURE_BLS381);
  });
});

describe('an exit signature after the switch to BLS12-381', () => {
  it('parses without a BN254 key, naming the node by its Ed25519 key', () => {
    const parsed = blsExitSignatureResponseSchema.parse({
      network,
      t: 0,
      result: {
        pubkey: ED25519,
        timestamp: 1_700_000_000,
        message: 'aa',
        signature: SIGNATURE_BLS381,
        aggregate_pubkey: 'bb'.repeat(96),
        non_signer_indices: [],
      },
    });
    expect(parsed.result.bls_pubkey).toBeUndefined();
    expect(parsed.result.pubkey).toBe(ED25519);
  });
});

describe('a contribution contract of the BLS12-381 contracts', () => {
  it('parses with no BN254 key', () => {
    const contract = {
      address: '0x1111111111111111111111111111111111111111',
      contributors: [],
      events: [],
      operator_address: '0x2222222222222222222222222222222222222222',
      service_node_pubkey: ED25519,
      status: 0,
      fee: 0,
      manual_finalize: false,
      pubkey_bls: null,
    };
    const parsed = contributionContractResponseSchema.parse({ network, t: 0, contracts: [contract] });
    expect(parsed.contracts[0]?.pubkey_bls).toBeNull();
  });
});

describe('a registration', () => {
  const registration = {
    operator: '0x2222222222222222222222222222222222222222',
    pubkey_bls: 'ab'.repeat(64),
    pubkey_ed25519: ED25519,
    sig_bls: 'ab'.repeat(128),
    sig_ed25519: 'ab'.repeat(64),
    timestamp: 1_700_000_000,
  };

  it('carries the BLS12-381 keys from an oxend with them', () => {
    const parsed = registrationsResponseSchema.parse({
      network,
      registrations: [
        {
          ...registration,
          pubkey_bls381: 'bb'.repeat(96),
          sig_bls381: SIGNATURE_BLS381,
          sig_ed25519_v2: 'cc'.repeat(64),
        },
      ],
    });
    expect(parsed.registrations[0]?.sig_ed25519_v2).toBe('cc'.repeat(64));
  });

  it('parses with null BLS12-381 keys from an older oxend', () => {
    const parsed = registrationsResponseSchema.parse({
      network,
      registrations: [{ ...registration, pubkey_bls381: null, sig_bls381: null, sig_ed25519_v2: null }],
    });
    expect(parsed.registrations[0]?.pubkey_bls381).toBeNull();
  });
});
