import { encodeRewardsBalances, formatSENT, parseSENT } from '../util';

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
