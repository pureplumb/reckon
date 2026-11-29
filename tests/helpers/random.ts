// Seeded random plans for property tests (math card 31). The library itself
// has no randomness; this is test code. The same seed always gives the same
// plan, so a failure is reproduced from its seed alone:
//
//   bun tests/helpers/random.ts 1234 > /tmp/plan.json   # print seed 1234's plan
//   bun run show /tmp/plan.json                        # and project it
import type { CashFlow, Household, Indexing, ProjectionInput } from "@/index";

/**
 * mulberry32: a small, fast 32-bit generator. Returns numbers in [0, 1).
 * Good enough to explore inputs; not for statistics or cryptography.
 */
export const mulberry32 = (seed: number): (() => number) => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

/** Helpers over a generator: ranges, choices and coin flips. */
const tools = (rand: () => number) => {
    const real = (lo: number, hi: number) => lo + (hi - lo) * rand();
    const int = (lo: number, hi: number) => Math.floor(real(lo, hi + 1)); // inclusive
    const chance = (p: number) => rand() < p;
    const pick = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)]!;
    const cents = (lo: number, hi: number) => Math.round(real(lo, hi) * 100) / 100;
    return { real, int, chance, pick, cents };
};

/**
 * A random plan that passes validation (design/validation.md). Ranges are wide
 * but realistic, and edge values (a $0 balance, a 0% return, a flow that has
 * already started, one person or two) come up often enough to be tested.
 */
export const randomPlan = (seed: number): ProjectionInput => {
    const { real, int, chance, pick, cents } = tools(mulberry32(seed));

    const startYear = int(2000, 2060);
    const years = chance(0.1) ? int(1, 3) : int(4, 60);
    const lastYear = startYear + years - 1;

    const people = chance(0.25) ? 0 : chance(0.5) ? 1 : 2;
    const household: Household | undefined = people === 0 ? undefined : {
        people: Array.from({ length: people }, (_, i) => ({
            id: ["pat", "sam"][i]!,
            birthYear: startYear - int(20, 95),
        })),
    };
    const birthYears = Object.fromEntries(
        (household?.people ?? []).map((p) => [p.id, p.birthYear]),
    );

    const indexing = (): Indexing =>
        pick(["inflation", "none", { rate: cents(-5, 10) / 100 }] as const);

    const flows: CashFlow[] = Array.from({ length: int(0, 6) }, (_, i) => {
        // A calendar range first, then each end written as a year, an age, or left out.
        const from = int(startYear - 20, lastYear + 5);
        const to = int(Math.max(from, startYear), lastYear + 10);
        const person = household && (people === 2 || chance(0.5))
            ? pick(household.people).id
            : undefined;
        const ageOwner = person ?? (people === 1 ? "pat" : undefined);
        const ageOf = (year: number) =>
            ageOwner === undefined ? undefined : year - birthYears[ageOwner]!;
        const validAge = (a: number | undefined) =>
            a !== undefined && a >= 0 && a <= 120;

        const dates: Partial<CashFlow> = {};
        const fromAge = ageOf(from);
        if (validAge(fromAge) && chance(0.5)) dates.fromAge = fromAge;
        else if (from >= startYear && chance(0.8)) dates.fromYear = from;
        const toAge = ageOf(to);
        if (validAge(toAge) && chance(0.5)) dates.toAge = toAge;
        else if (chance(0.7)) dates.toYear = to;

        const base = {
            id: `f${i}`,
            amount: chance(0.05) ? 0 : cents(0, 100_000),
            ...(person ? { person } : {}),
            ...dates,
        };
        return chance(0.6)
            ? {
                ...base,
                type: "income",
                source: pick(["pension", "socialSecurity", "other"] as const),
                indexing: indexing(),
            }
            : {
                ...base,
                type: "contribution",
                ...(chance(0.5) ? { indexing: indexing() } : {}),
            };
    });

    return {
        timeline: { startYear, years },
        assumptions: {
            returnRate: chance(0.1) ? 0 : real(-0.3, 0.3),
            inflationRate: chance(0.1) ? 0 : real(-0.02, 0.1),
        },
        portfolio: { startBalance: chance(0.1) ? 0 : cents(0, 3_000_000) },
        spending: { annual: chance(0.05) ? 0 : cents(0, 200_000) },
        ...(flows.length ? { flows } : {}),
        ...(household ? { household } : {}),
    };
};

if (import.meta.main) {
    const seed = Number(Bun.argv[2]);
    if (!Number.isInteger(seed)) {
        console.error("usage: bun tests/helpers/random.ts <seed>");
        process.exit(1);
    }
    console.log(JSON.stringify(randomPlan(seed), null, 2));
}
