import { describe, expect, test } from "bun:test";
import { indexedAmount } from "@/core/indexing";

describe("indexedAmount", () => {
    test('"inflation" multiplies by the price index it is given', () => {
        expect(indexedAmount(1_000, "inflation", 1, 1)).toBe(1_000);
        expect(indexedAmount(1_000, "inflation", 1.0609, 3)).toBeCloseTo(1_060.9, 9);
    });

    test('"none" is the amount in every year, whatever the index', () => {
        expect(indexedAmount(1_000, "none", 1.5, 10)).toBe(1_000);
    });

    test("{ rate } compounds from year 1 and ignores the price index", () => {
        expect(indexedAmount(1_000, { rate: 0.1 }, 99, 1)).toBe(1_000);
        expect(indexedAmount(1_000, { rate: 0.1 }, 99, 3)).toBeCloseTo(1_210, 9);
    });
});
