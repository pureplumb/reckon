// Property tests: properties that must hold for every valid plan, checked on
// many seeded random plans (tests/helpers/random.ts). A failure names its seed;
// reproduce it alone with `SEED=<n> bun test properties`, and print the plan
// with `bun tests/helpers/random.ts <n>`.
import { describe, expect, test } from "bun:test";
import { projectPortfolio } from "@/index";
import { expectEquationsHold } from "../helpers/equations";
import { randomPlan } from "../helpers/random";

const SEEDS = process.env.SEED !== undefined
    ? [Number(process.env.SEED)]
    : Array.from({ length: 500 }, (_, i) => i + 1);

/** Runs `check` on every seed's plan; a failure is rethrown with its seed. */
const forEverySeed = (check: (seed: number) => void) => {
    for (const seed of SEEDS) {
        try {
            check(seed);
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            throw new Error(`seed ${seed}: ${message}`);
        }
    }
};

describe("every random plan", () => {
    test("is valid: the generator only makes plans validation accepts", () => {
        forEverySeed((seed) => {
            projectPortfolio(randomPlan(seed));
        });
    });

    test("satisfies the two yearly equations", () => {
        forEverySeed((seed) => expectEquationsHold(projectPortfolio(randomPlan(seed))));
    });

    test("has one row per year, numbered from 1", () => {
        forEverySeed((seed) => {
            const plan = randomPlan(seed);
            const { years } = projectPortfolio(plan);
            expect(years.map((y) => y.year)).toEqual(
                Array.from({ length: plan.timeline.years }, (_, i) => i + 1),
            );
        });
    });

    test("is deterministic, and leaves its input unchanged", () => {
        forEverySeed((seed) => {
            const plan = randomPlan(seed);
            const before = structuredClone(plan);
            const first = projectPortfolio(plan);
            expect(projectPortfolio(plan)).toEqual(first);
            expect(plan).toEqual(before);
        });
    });
});

describe("the generator", () => {
    test("gives the same plan for the same seed", () => {
        expect(randomPlan(42)).toEqual(randomPlan(42));
        expect(randomPlan(42)).not.toEqual(randomPlan(43));
    });

    // Without these the properties could pass by never meeting the hard cases.
    test("reaches the edge cases", () => {
        const plans = SEEDS.length > 1 ? SEEDS.map(randomPlan) : [];
        if (!plans.length) return; // a single SEED run skips this
        const some = (f: (p: ReturnType<typeof randomPlan>) => boolean) =>
            plans.some(f);
        expect(some((p) => p.portfolio.startBalance === 0)).toBe(true);
        expect(some((p) => p.assumptions.returnRate === 0)).toBe(true);
        expect(some((p) => p.assumptions.returnRate < 0)).toBe(true);
        expect(some((p) => p.household === undefined)).toBe(true);
        expect(some((p) => p.household?.people.length === 1)).toBe(true);
        expect(some((p) => p.household?.people.length === 2)).toBe(true);
        expect(some((p) => (p.flows ?? []).some((f) => f.fromAge !== undefined))).toBe(true);
        expect(some((p) => (p.flows ?? []).some((f) => f.type === "contribution"))).toBe(true);
        expect(
            some((p) => projectPortfolio(p).summary.firstShortfallYear !== null),
        ).toBe(true);
    });
});
