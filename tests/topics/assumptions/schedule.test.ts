import { describe, expect, test } from "bun:test";
import {
    economyFor,
    inflationByYear,
    priceIndexes,
} from "@/topics/assumptions/schedule";
import { projectionYears } from "@/topics/timeline/schedule";

describe("priceIndexes (math card 2)", () => {
    test("constant 3%: one value per year boundary, starting at 1", () => {
        const index = priceIndexes([0.03, 0.03, 0.03]);
        expect(index).toHaveLength(4); // years + 1: the end of the last year too
        expect(index[0]).toBe(1);
        expect(index[1]).toBe(1.03);
        expect(index[2]).toBeCloseTo(1.0609, 12);
        expect(index[3]).toBeCloseTo(1.092727, 12);
    });

    test("a running product, so inflation can change every year", () => {
        // 3% then 4%: 1.03 × 1.04 = 1.0712, not 1.035²
        expect(priceIndexes([0.03, 0.04])[2]).toBeCloseTo(1.0712, 12);
    });

    test("matches (1 + i)^n for constant inflation, within floating-point noise", () => {
        const index = priceIndexes(Array(40).fill(0.025));
        index.forEach((v, n) => expect(v).toBeCloseTo(1.025 ** n, 9));
    });

    test("0% inflation stays exactly 1; deflation falls", () => {
        expect(priceIndexes([0, 0, 0])).toEqual([1, 1, 1, 1]);
        expect(priceIndexes([-0.02])[1]).toBe(0.98);
    });

    test("no years: just today", () => {
        expect(priceIndexes([])).toEqual([1]);
    });
});

describe("inflationByYear", () => {
    test("one rate per projection year (constant until stage 10)", () => {
        expect(inflationByYear({ returnRate: 0.05, inflationRate: 0.03 }, 3))
            .toEqual([0.03, 0.03, 0.03]);
    });
});

describe("economyFor", () => {
    const assumptions = { returnRate: 0.05, inflationRate: 0.03 };
    const indexes = priceIndexes([0.03, 0.03, 0.03]);
    const [y1, , y3] = projectionYears({ startYear: 2026, years: 3 });

    test("year n starts at index n - 1 and ends at index n (math card 4)", () => {
        expect(economyFor(assumptions, indexes, y1!).priceIndex).toEqual({
            start: 1,
            end: 1.03,
        });
        const { start, end } = economyFor(assumptions, indexes, y3!).priceIndex;
        expect(start).toBeCloseTo(1.0609, 12);
        expect(end).toBeCloseTo(1.092727, 12);
    });

    test("the nominal return is the input's, every year", () => {
        expect(economyFor(assumptions, indexes, y3!).nominalReturn).toBe(0.05);
    });
});
