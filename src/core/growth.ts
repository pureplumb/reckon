/**
 * Value in projection year `year` of an amount that grows at a fixed `rate`
 * from year 1: amount * (1 + rate)^(year - 1). Used for a flow's
 * `indexing: { rate }`. Growth with inflation uses the price index instead
 * (topics/assumptions/schedule.ts), so inflation can vary by year.
 */
export const amountInYear = (
    amount: number,
    rate: number,
    year: number,
): number => amount * (1 + rate) ** (year - 1);
