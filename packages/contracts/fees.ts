import { formatUnits } from 'viem';

/** Below this, a fee in ETH reads as "< 0.000001": its digits would only be zeros to read past. */
export const SMALLEST_SHOWN_FEE = 0.000001;

/** The fee of a call: a gas price of 0 makes a fee of 0, not a missing one. */
export const feeOf = (gasAmount: bigint | null, gasPrice: bigint | null): bigint | null =>
  gasAmount !== null && gasPrice !== null ? gasAmount * gasPrice : null;

/** The sum of the parts known, or null while none is. */
export const sumKnown = (...parts: Array<bigint | null | undefined>): bigint | null =>
  parts.some((part) => part !== null && part !== undefined)
    ? parts.reduce<bigint>((total, part) => total + (part ?? 0n), 0n)
    : null;

/** A fee in wei as ETH, without the symbol, to at most `maximumSignificantDigits` digits. */
export function formatFeeAmount(
  fee: bigint,
  maximumSignificantDigits: number,
  locale?: string
): string {
  const eth = Number(formatUnits(fee, 18));
  const format = (value: number) =>
    new Intl.NumberFormat(locale, { maximumSignificantDigits }).format(value);
  return eth > 0 && eth < SMALLEST_SHOWN_FEE ? `< ${format(SMALLEST_SHOWN_FEE)}` : format(eth);
}
