import { describe, expect, test } from "bun:test";
import { type ProjectionInput, projectPortfolio } from "@/index";
import { expectEquationsHold } from "../helpers/equations";

// Worked example from design/projection.md
const example: ProjectionInput = {
    timeline: { startYear: 2026, years: 3 },
    assumptions: { returnRate: 0.05, inflationRate: 0.03 },
    portfolio: { startBalance: 1_000_000 },
    spending: { annual: 40_000 },
};

type Group = Exclude<keyof ProjectionInput, "flows">;
type Overrides = { [G in Group]?: Partial<ProjectionInput[G]> };

/** `base` with the given fields replaced, group by group. */
const withInput = (
    base: ProjectionInput,
    o: Overrides = {},
): ProjectionInput => ({
    ...base,
    timeline: { ...base.timeline, ...o.timeline },
    assumptions: { ...base.assumptions, ...o.assumptions },
    portfolio: { ...base.portfolio, ...o.portfolio },
    spending: { ...base.spending, ...o.spending },
});

/**
 * Projects the worked example with the given fields replaced, and checks the
 * yearly equations on the result.
 */
const project = (o: Overrides = {}) => {
    const result = projectPortfolio(withInput(example, o));
    expectEquationsHold(result);
    return result;
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("worked example", () => {
    const { years, summary } = project();

    test.each([
        // year, start, withdrawal, growth, end, endReal
        [1, 1_000_000, 40_000, 48_000, 1_008_000, 978_640.78],
        [2, 1_008_000, 41_200, 48_340, 1_015_140, 956_866.81],
        [3, 1_015_140, 42_436, 48_635.2, 1_021_339.2, 934_670.05],
    ])("year %i", (year, start, withdrawal, growth, end, endReal) => {
        const row = years[year - 1]!;
        expect(row.year).toBe(year);
        expect(row.startBalance).toBeCloseTo(start);
        expect(row.withdrawal).toBeCloseTo(withdrawal);
        expect(row.shortfall).toBe(0);
        expect(row.growth).toBeCloseTo(growth);
        expect(row.endBalance).toBeCloseTo(end);
        expect(row.endBalanceReal).toBeCloseTo(endReal);
    });

    test("summary", () => {
        expect(summary.endBalance).toBeCloseTo(1_021_339.2);
        expect(summary.endBalanceReal).toBeCloseTo(934_670.05);
        expect(summary.totalWithdrawn).toBeCloseTo(123_636);
        expect(summary.totalShortfall).toBe(0);
        expect(summary.firstShortfallYear).toBeNull();
    });
});

describe("withdrawals and growth", () => {
    test("0% return and 0% inflation: balance drops by exactly the withdrawal", () => {
        const { years } = project({
            timeline: { years: 5 },
            assumptions: { returnRate: 0, inflationRate: 0 },
            portfolio: { startBalance: 1_000 },
            spending: { annual: 100 },
        });
        expect(years.map((y) => y.endBalance)).toEqual([
            900,
            800,
            700,
            600,
            500,
        ]);
        expect(years.every((y) => y.withdrawal === 100 && y.growth === 0)).toBe(
            true,
        );
    });

    test("year 1 withdrawal is not inflated; inflation compounds from year 2", () => {
        const { years } = project({ timeline: { years: 4 } });
        expect(years[0]!.withdrawal).toBe(40_000);
        expect(years[3]!.withdrawal).toBeCloseTo(40_000 * 1.03 ** 3);
    });

    test("withdrawal happens before growth", () => {
        const { years } = project({ timeline: { years: 1 } });
        expect(years[0]!.growth).toBeCloseTo((1_000_000 - 40_000) * 0.05);
    });

    test("no withdrawal: balance compounds at the return rate", () => {
        const { summary } = project({
            spending: { annual: 0 },
            timeline: { years: 10 },
        });
        expect(summary.endBalance).toBeCloseTo(1_000_000 * 1.05 ** 10);
        expect(summary.totalWithdrawn).toBe(0);
    });

    test("negative return shrinks the balance but never below 0", () => {
        const { years } = project({
            assumptions: { returnRate: -0.5 },
            timeline: { years: 10 },
        });
        expect(years[0]!.endBalance).toBeCloseTo(480_000);
        expect(years.every((y) => y.endBalance >= 0)).toBe(true);
    });

    test("each year starts with the previous year's end balance", () => {
        const { years } = project({ timeline: { years: 10 } });
        for (let i = 1; i < years.length; i++) {
            expect(years[i]!.startBalance).toBe(years[i - 1]!.endBalance);
        }
    });

    test("real balance divides by cumulative inflation to that year", () => {
        const { years } = project({ timeline: { years: 5 } });
        years.forEach((y) => {
            expect(y.endBalanceReal).toBeCloseTo(y.endBalance / 1.03 ** y.year);
        });
    });

    // Independent of the formula above: when the return equals inflation and
    // nothing moves, the money keeps its value, so the real balance stays at
    // the start balance. Dividing by (1 + inflation)^(year - 1) would show
    // 3% real growth instead.
    test("real balance is flat when the return equals inflation", () => {
        const { years } = project({
            assumptions: { returnRate: 0.03, inflationRate: 0.03 },
            spending: { annual: 0 },
            timeline: { years: 10 },
        });
        years.forEach((y) => {
            expect(y.endBalance).toBeCloseTo(1_000_000 * 1.03 ** y.year);
            expect(y.endBalanceReal).toBeCloseTo(1_000_000);
        });
    });

    test("summary totals match the yearly rows", () => {
        const { years, summary } = project({ timeline: { years: 30 } });
        expect(summary.endBalance).toBe(years.at(-1)!.endBalance);
        expect(summary.endBalanceReal).toBe(years.at(-1)!.endBalanceReal);
        expect(summary.totalWithdrawn).toBeCloseTo(
            sum(years.map((y) => y.withdrawal)),
        );
    });
});

describe("depletion", () => {
    // $100, $60/yr, 10% inflation: targets 60, 66, 72.60, 79.86
    const { years, summary } = project({
        timeline: { years: 4 },
        assumptions: { returnRate: 0, inflationRate: 0.1 },
        portfolio: { startBalance: 100 },
        spending: { annual: 60 },
    });

    test("output always has one row per year", () => {
        expect(years).toHaveLength(4);
    });

    test("withdrawal is capped at the remaining balance, with a partial shortfall", () => {
        expect(years[0]!.withdrawal).toBe(60);
        expect(years[0]!.shortfall).toBe(0);
        expect(years[1]!.withdrawal).toBe(40);
        expect(years[1]!.shortfall).toBeCloseTo(26);
        expect(years[1]!.endBalance).toBe(0);
    });

    test("years after depletion have zero balances and the full target as shortfall", () => {
        expect(years[2]).toMatchObject({
            startBalance: 0,
            withdrawal: 0,
            growth: 0,
            endBalance: 0,
        });
        expect(years[2]!.shortfall).toBeCloseTo(72.6);
        expect(years[3]!.shortfall).toBeCloseTo(79.86);
    });

    test("summary", () => {
        expect(summary.firstShortfallYear).toBe(2);
        expect(summary.endBalance).toBe(0);
        expect(summary.totalWithdrawn).toBe(100);
        expect(summary.totalShortfall).toBeCloseTo(26 + 72.6 + 79.86);
    });

    test("withdrawal plus shortfall always equals the inflation-adjusted target", () => {
        years.forEach((y) => {
            expect(y.withdrawal + y.shortfall).toBeCloseTo(
                60 * 1.1 ** (y.year - 1),
            );
        });
    });
});

describe("calendarYear", () => {
    test("set from startYear when given", () => {
        const { years } = project({ timeline: { startYear: 2026 } });
        expect(years.map((y) => y.calendarYear)).toEqual([2026, 2027, 2028]);
    });
});

describe("input validation", () => {
    const run = (o: Overrides) => () => project(o);

    // [group, field, value]; the type only allows fields of that group.
    type Case = {
        [G in Group]: [G, keyof ProjectionInput[G] & string, number];
    }[Group];
    const override = (group: Group, field: string, value: number) =>
        ({ [group]: { [field]: value } }) as Overrides;

    test("valid input does not throw", () => {
        expect(run({})).not.toThrow();
    });

    // Each case: the invalid value is rejected with a RangeError whose message
    // starts with the field's full path and includes the value it got
    // (design/validation.md#errors).
    test.each<Case>([
        ["portfolio", "startBalance", -1],
        ["portfolio", "startBalance", -0.01],
        ["portfolio", "startBalance", NaN],
        ["portfolio", "startBalance", Infinity],
        ["assumptions", "returnRate", -1],
        ["assumptions", "returnRate", -1.5],
        ["assumptions", "returnRate", 1.0001],
        ["assumptions", "returnRate", NaN],
        ["assumptions", "inflationRate", -1],
        ["assumptions", "inflationRate", 1.0001],
        ["assumptions", "inflationRate", NaN],
        ["spending", "annual", -1],
        ["spending", "annual", NaN],
        ["spending", "annual", Infinity],
        ["timeline", "years", 0],
        ["timeline", "years", 151],
        ["timeline", "years", 2.5],
        ["timeline", "years", NaN],
        ["timeline", "startYear", 2026.5],
        ["timeline", "startYear", NaN],
    ])("rejects %s.%s = %p", (group, field, value) => {
        const call = run(override(group, field, value));
        expect(call).toThrow(RangeError);
        expect(call).toThrow(new RegExp(`^${group}\\.${field} must `));
        expect(call).toThrow(`got ${value}`);
    });

    test.each<Case>([
        ["portfolio", "startBalance", 0],
        ["assumptions", "returnRate", -0.9999],
        ["assumptions", "returnRate", 1],
        ["assumptions", "inflationRate", -0.9999],
        ["assumptions", "inflationRate", 1],
        ["spending", "annual", 0],
        ["timeline", "years", 1],
        ["timeline", "years", 150],
    ])("accepts boundary %s.%s = %p", (group, field, value) => {
        expect(run(override(group, field, value))).not.toThrow();
    });

    test("flows are validated, with their index in the path", () => {
        const input: ProjectionInput = {
            ...example,
            flows: [{ id: "savings", type: "contribution", amount: -5 }],
        };
        const call = () => projectPortfolio(input);
        expect(call).toThrow(RangeError);
        expect(call).toThrow("flows[0].amount must be >= 0, got -5");
    });

    test("flow years are checked against the timeline's startYear", () => {
        const input: ProjectionInput = {
            ...example,
            timeline: { startYear: 2030, years: 3 },
            flows: [{ id: "savings", type: "contribution", amount: 1, fromYear: 2029 }],
        };
        expect(() => projectPortfolio(input)).toThrow(/^flows\[0\]\.fromYear .* \(2030\), got 2029$/);
    });

    test("the household is validated, and before flows that refer to it", () => {
        const input: ProjectionInput = {
            ...example,
            household: { people: [{ id: "pat", birthYear: 2030 }] },
            flows: [{ id: "ss", type: "income", source: "socialSecurity",
                amount: 1, indexing: "none", person: "alex" }],
        };
        expect(() => projectPortfolio(input)).toThrow(RangeError);
        expect(() => projectPortfolio(input)).toThrow(/^household\.people\[0\]\.birthYear .*, got 2030$/);
    });

    test("flows are checked against the household's people", () => {
        const input: ProjectionInput = {
            ...example,
            household: { people: [{ id: "pat", birthYear: 1960 }] },
            flows: [{ id: "ss", type: "income", source: "socialSecurity",
                amount: 1, indexing: "none", person: "alex" }],
        };
        expect(() => projectPortfolio(input)).toThrow('flows[0].person must name a person in household.people, got "alex"');
        const ok = { ...input, flows: [{ ...input.flows![0]!, person: "pat", fromAge: 67 }] } as ProjectionInput;
        expect(() => projectPortfolio(ok)).not.toThrow();
    });

    test("an invalid timeline is reported before flows that depend on it", () => {
        const input: ProjectionInput = {
            ...example,
            timeline: { startYear: NaN, years: 3 },
            flows: [{ id: "savings", type: "contribution", amount: 1, fromYear: 2029 }],
        };
        expect(() => projectPortfolio(input)).toThrow(/^timeline\.startYear/);
    });

    test.each(["returnRate", "inflationRate"] as const)(
        "%s entered as a percent gives the units hint",
        (field) => {
            expect(run({ assumptions: { [field]: 5 } })).toThrow(
                "0.05 means 5%",
            );
        },
    );
});
