import { feeOf, formatFeeAmount, sumKnown } from '@session/contracts/fees';

describe('feeOf', () => {
  it('is gas times price', () => {
    expect(feeOf(117_684n, 8n)).toBe(941_472n);
  });

  it('is 0 on a chain whose gas costs nothing, not missing', () => {
    expect(feeOf(117_684n, 0n)).toBe(0n);
  });

  it('is missing while either estimate is', () => {
    expect(feeOf(null, 8n)).toBeNull();
    expect(feeOf(117_684n, null)).toBeNull();
  });
});

describe('sumKnown', () => {
  it('adds the parts known', () => {
    expect(sumKnown(2n, null, 3n)).toBe(5n);
  });

  it('keeps a total of 0', () => {
    expect(sumKnown(0n, 0n)).toBe(0n);
  });

  it('is missing while no part is known', () => {
    expect(sumKnown(null, undefined)).toBeNull();
  });
});

describe('formatFeeAmount', () => {
  const gwei = 10n ** 9n;

  it('shows a usual fee to its significant digits', () => {
    expect(formatFeeAmount(226_000n * gwei, 3, 'en')).toBe('0.000226');
  });

  it('shows a fee too small to read as below the smallest one shown', () => {
    expect(formatFeeAmount(941_472n, 3, 'en')).toBe('< 0.000001');
  });

  it('shows the smallest fee shown as itself', () => {
    expect(formatFeeAmount(1_000n * gwei, 3, 'en')).toBe('0.000001');
  });

  it('shows a fee of 0 as 0', () => {
    expect(formatFeeAmount(0n, 3, 'en')).toBe('0');
  });
});
