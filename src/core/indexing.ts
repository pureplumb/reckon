import { amountInYear } from "./growth";

/** How an amount grows each year. */
export type Indexing = "inflation" | "none" | { rate: number };

/**
 * An amount stated in today's dollars, in projection year `year`:
 * - `"inflation"`: amount × the price index at the start of the year (math card 2)
 * - `"none"`: the amount, unchanged (a fixed nominal amount)
 * - `{ rate }`: amount × (1 + rate)^(year - 1)
 */
export const indexedAmount = (
    amount: number,
    indexing: Indexing,
    priceIndex: number,
    year: number,
): number =>
    indexing === "inflation"
        ? amount * priceIndex
        : indexing === "none"
        ? amount
        : amountInYear(amount, indexing.rate, year);
