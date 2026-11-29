import { describe, expect, test } from "bun:test";
import { priceIndexes } from "@/topics/assumptions/schedule";
import { spendingFor } from "@/topics/spending/schedule";

describe("spendingFor", () => {
    test("year 1 (index 1) is the amount as given", () => {
        expect(spendingFor({ annual: 60_000 }, 1)).toEqual({ spending: 60_000 });
    });

    test("later years: today's amount × the start-of-year price index", () => {
        // The worked example in design/projection.md: 3% inflation
        const index = priceIndexes([0.03, 0.03, 0.03, 0.03]);
        expect(index.slice(0, 4).map((i) => spendingFor({ annual: 60_000 }, i).spending))
            .toEqual([60_000, 61_800, expect.closeTo(63_654, 6), expect.closeTo(65_563.62, 2)]);
    });

    test("varying inflation: each year's spending follows that year's index", () => {
        // 2%, then 10%: 60,000 → 61,200 → 67,320 (not 60,000 × 1.06²)
        const index = priceIndexes([0.02, 0.1]);
        expect(spendingFor({ annual: 60_000 }, index[2]!).spending).toBeCloseTo(67_320, 6);
    });
});
