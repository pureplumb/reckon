// Schedule builder for the economic assumptions (design/projection.md#algorithm).
// Used by engine/schedule.ts buildSchedule.
import type { YearRef } from "../timeline/types";
import type { Assumptions, EconomySlice } from "./types";

/**
 * The price index at the start of each year, plus the end of the last
 * (math card 2): I_1 = 1 and I_{n+1} = I_n × (1 + i_n), a running product, so
 * inflation can differ every year. Returns `inflation.length + 1` values:
 * year n starts at index[n - 1] and ends at index[n].
 *
 * priceIndexes([0.03, 0.03, 0.03]) → [1, 1.03, 1.0609, 1.092727]
 */
export const priceIndexes = (inflation: readonly number[]): number[] => {
    const index = [1];
    for (const rate of inflation) index.push(index.at(-1)! * (1 + rate));
    return index;
};

/**
 * Inflation for each projection year. Constant for now; stage 10 lets the
 * input give a sequence, and only this function changes.
 */
export const inflationByYear = (
    assumptions: Assumptions,
    years: number,
): number[] => Array.from({ length: years }, () => assumptions.inflationRate);

/** The assumptions slice for year `y`, from the indexes built once above. */
export const economyFor = (
    assumptions: Assumptions,
    indexes: readonly number[],
    y: YearRef,
): EconomySlice => ({
    priceIndex: { start: indexes[y.year - 1]!, end: indexes[y.year]! },
    nominalReturn: assumptions.returnRate,
});
