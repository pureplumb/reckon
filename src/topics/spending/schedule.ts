import type { SpendingInput, SpendingSlice } from "./types";

/**
 * Spending for a year: the amount in today's dollars × the price index at the
 * start of that year (math card 2). Spending moves at the start of the year,
 * so year 1 (index 1) is the amount as given.
 */
export const spendingFor = (
    spending: SpendingInput,
    priceIndex: number,
): SpendingSlice => ({
    spending: spending.annual * priceIndex,
});
