/** The economic assumption input fields. */
export interface Assumptions {
    returnRate: number; // nominal annual return, e.g. 0.05
    inflationRate: number; // annual, e.g. 0.03
}

/**
 * The fields the assumptions topic adds to each schedule row (stage 4, slice
 * 4b). Becomes the `economy` topic's slice in slice 4f.
 */
export interface EconomySlice {
    /**
     * The price index at the start and end of the year (math card 2): how many
     * of that moment's dollars buy what $1 bought at the start of year 1.
     * Amounts that move at the start of a year use `start`; balances measured
     * at the end of a year use `end` (math card 4).
     */
    priceIndex: { start: number; end: number };
    nominalReturn: number; // the year's return on the portfolio
}
