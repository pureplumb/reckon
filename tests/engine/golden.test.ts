// Every fixture in tests/fixtures/ must project to its saved golden output
// (tests/helpers/golden.ts), and satisfy the two yearly equations.
import { describe, expect, test } from "bun:test";
import { projectPortfolio } from "@/index";
import { expectEquationsHold } from "../helpers/equations";
import {
    differences,
    expectMatchesGolden,
    fixtureNames,
    goldenPath,
    loadInput,
} from "../helpers/golden";

describe("golden outputs", () => {
    test("every fixture has a golden", async () => {
        const missing = [];
        for (const name of fixtureNames()) {
            if (!(await Bun.file(goldenPath(name)).exists())) missing.push(name);
        }
        expect(missing).toEqual([]); // run `bun run golden:update <name>` to create one
    });

    for (const name of fixtureNames()) {
        test(name, async () => {
            const result = projectPortfolio(await loadInput(name));
            expectEquationsHold(result);
            await expectMatchesGolden(result, name);
        });
    }
});

// The comparison itself: it has to fail on a real change, and pass on noise.
describe("differences", () => {
    test("ignores floating-point noise within the tolerance", () => {
        expect(differences({ a: 0.1 + 0.2 }, { a: 0.3 })).toEqual([]);
        expect(differences([1_000_000 * (1 + 1e-12)], [1_000_000])).toEqual([]);
    });

    test("reports a change of a cent, with its path", () => {
        expect(differences({ years: [{ withdrawal: 40_000.01 }] }, {
            years: [{ withdrawal: 40_000 }],
        })).toEqual(["result.years[0].withdrawal: expected 40000, got 40000.01"]);
    });

    test("reports added and missing fields", () => {
        // Expected keys are visited first, so a missing field is listed first.
        expect(differences({ a: 1, b: 2 }, { a: 1, c: 3 })).toEqual([
            "result.c: missing, expected 3",
            "result.b: not expected, got 2",
        ]);
    });

    test("compares non-numbers exactly", () => {
        expect(differences({ y: null }, { y: 2031 })).toEqual([
            "result.y: expected 2031, got null",
        ]);
    });
});
