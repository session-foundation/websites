import {
  encodeBls381PubKey,
  encodeBls381Signature,
  encodeRewardsBalances,
  formatSENT,
  getContractErrorName,
  parseSENT,
} from '../util';

// #region - formatSENT

describe('formatSENT', () => {
  test('should return the formatted value', () => {
    expect(formatSENT(BigInt(1000000000000))).toBe('1000');
    expect(formatSENT(BigInt(100000000000))).toBe('100');
    expect(formatSENT(BigInt(10000000000))).toBe('10');
    expect(formatSENT(BigInt(1000000000))).toBe('1');
    expect(formatSENT(BigInt(100000000))).toBe('0.1');
    expect(formatSENT(BigInt(10000000))).toBe('0.01');
    expect(formatSENT(BigInt(1000000))).toBe('0.001');
    expect(formatSENT(BigInt(100000))).toBe('0.0001');
    expect(formatSENT(BigInt(10000))).toBe('0.00001');
    expect(formatSENT(BigInt(1000))).toBe('0.000001');
    expect(formatSENT(BigInt(100))).toBe('0.0000001');
    expect(formatSENT(BigInt(10))).toBe('0.00000001');
    expect(formatSENT(BigInt(1))).toBe('0.000000001');
  });
});

// #endregion
// #region - parseSENT

describe('parseSENT', () => {
  test('should return the parsed value', () => {
    expect(parseSENT('1000')).toBe(BigInt(1000000000000));
    expect(parseSENT('100')).toBe(BigInt(100000000000));
    expect(parseSENT('10')).toBe(BigInt(10000000000));
    expect(parseSENT('1')).toBe(BigInt(1000000000));
    expect(parseSENT('0.1')).toBe(BigInt(100000000));
    expect(parseSENT('0.01')).toBe(BigInt(10000000));
    expect(parseSENT('0.001')).toBe(BigInt(1000000));
    expect(parseSENT('0.0001')).toBe(BigInt(100000));
    expect(parseSENT('0.00001')).toBe(BigInt(10000));
    expect(parseSENT('0.000001')).toBe(BigInt(1000));
    expect(parseSENT('0.0000001')).toBe(BigInt(100));
    expect(parseSENT('0.00000001')).toBe(BigInt(10));
    expect(parseSENT('0.000000001')).toBe(BigInt(1));
  });
});

// #endregion

describe('encodeRewardsBalances', () => {
  test('packs each token and its 32-byte amount, in order', () => {
    const encoded = encodeRewardsBalances([
      { token: '0x0D8DC3494421F70A74767bD6BCdc187F141fa4c3', amount: 0x2e225278n },
      { token: '0xbA8348828e7Ba0B9b914c50CF8B81C2A539243f7', amount: 0x123de9ab152680c4709en },
    ]);
    expect(encoded).toBe(
      `0x0d8dc3494421f70a74767bd6bcdc187f141fa4c3${'2e225278'.padStart(64, '0')}` +
        `ba8348828e7ba0b9b914c50cf8b81c2a539243f7${'123de9ab152680c4709e'.padStart(64, '0')}`
    );
  });

  test('is empty for no balances', () => {
    expect(encodeRewardsBalances([])).toBe('0x');
  });
});

/** `count` bytes counting up from `start`, as hex: each 32-byte word is recognisable. */
const countingBytes = (count: number, start = 0) =>
  Array.from({ length: count }, (_, i) => ((start + i) % 256).toString(16).padStart(2, '0')).join('');

describe('encodeBls381PubKey', () => {
  test('cuts the 96 bytes into three contiguous 32-byte words', () => {
    const key = countingBytes(96);
    expect(encodeBls381PubKey(key)).toEqual([
      `0x${key.slice(0, 64)}`,
      `0x${key.slice(64, 128)}`,
      `0x${key.slice(128, 192)}`,
    ]);
  });

  test('takes the key with or without 0x, in either case', () => {
    const key = countingBytes(96, 160);
    expect(encodeBls381PubKey(`0x${key.toUpperCase()}`)).toEqual(encodeBls381PubKey(key));
  });

  test('refuses a key of another length, such as a 64-byte BN254 key', () => {
    expect(() => encodeBls381PubKey(countingBytes(64))).toThrow();
    expect(() => encodeBls381PubKey(countingBytes(97))).toThrow();
  });

  test('refuses a key that is not hex', () => {
    expect(() => encodeBls381PubKey('zz'.repeat(96))).toThrow();
  });
});

describe('encodeBls381Signature', () => {
  test('cuts the 192 bytes into six contiguous 32-byte words', () => {
    const signature = countingBytes(192);
    expect(encodeBls381Signature(signature)).toEqual(
      Array.from({ length: 6 }, (_, i) => `0x${signature.slice(i * 64, (i + 1) * 64)}`)
    );
  });

  test('refuses a signature of another length, such as a 128-byte BN254 signature', () => {
    expect(() => encodeBls381Signature(countingBytes(128))).toThrow();
    expect(() => encodeBls381Signature(countingBytes(191))).toThrow();
  });
});

describe('getContractErrorName', () => {
  /** A revert whose selector viem couldn't decode with the called contract's ABI */
  const revertWithSelector = (signature: string) =>
    Object.assign(new Error('reverted'), {
      name: 'ContractFunctionExecutionError',
      cause: { name: 'ContractFunctionRevertedError', signature },
    });

  test('names a BLS12-381 library error, which no ABI lists', () => {
    expect(getContractErrorName(revertWithSelector('0x4df45e2f'))).toBe('PairingFailed');
  });

  test('names an error of the upgraded rewards contract', () => {
    // BLS381ModeActive()
    expect(getContractErrorName(revertWithSelector('0x71859816'))).toBe('BLS381ModeActive');
  });

  test("names an error only today's contribution contract has", () => {
    // OnlyOperatorIsAuthorised(address,address)
    expect(getContractErrorName(revertWithSelector('0x21afccb1'))).toBe(
      'OnlyOperatorIsAuthorised'
    );
  });
});
