// Golden outputs: the saved result of projecting each fixture in
// tests/fixtures/. A refactor that should change no number (a "neutral" slice)
// must leave every golden matching. Goldens change only when someone runs
// `bun run golden:update` on purpose, and the diff is reviewed as values.
import { expect } from "bun:test";
import { Glob } from "bun";
import { join } from "node:path";
import type { ProjectionInput, ProjectionResult } from "@/index";
import { within } from "./tolerance";

export const FIXTURES_DIR = join(import.meta.dir, "..", "fixtures");

/** Fixture names: every `<name>.json` in tests/fixtures/ that isn't a golden. */
export const fixtureNames = (): string[] =>
    [...new Glob("*.json").scanSync(FIXTURES_DIR)]
        .filter((f) => !f.endsWith(".golden.json"))
        .map((f) => f.replace(/\.json$/, ""))
        .sort();

export const inputPath = (name: string) => join(FIXTURES_DIR, `${name}.json`);
export const goldenPath = (name: string) =>
    join(FIXTURES_DIR, `${name}.golden.json`);

export const loadInput = async (name: string): Promise<ProjectionInput> =>
    (await Bun.file(inputPath(name)).json()) as ProjectionInput;

export const loadGolden = async (name: string): Promise<ProjectionResult> =>
    (await Bun.file(goldenPath(name)).json()) as ProjectionResult;

/**
 * Every difference between `actual` and `expected`, as `path: expected X, got
 * Y` lines. Numbers are compared with `within` (tests/helpers/tolerance.ts);
 * everything else, including which keys exist, must match exactly.
 */
export const differences = (
    actual: unknown,
    expected: unknown,
    path = "result",
): string[] => {
    if (typeof expected === "number" && typeof actual === "number") {
        return within(actual, expected)
            ? []
            : [`${path}: expected ${expected}, got ${actual}`];
    }
    if (
        expected !== null && actual !== null &&
        typeof expected === "object" && typeof actual === "object"
    ) {
        if (Array.isArray(expected) !== Array.isArray(actual)) {
            return [`${path}: expected ${Array.isArray(expected) ? "an array" : "an object"}`];
        }
        const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
        return [...keys].flatMap((k) => {
            const sub = Array.isArray(expected) ? `${path}[${k}]` : `${path}.${k}`;
            if (!(k in expected)) return [`${sub}: not expected, got ${JSON.stringify((actual as any)[k])}`];
            if (!(k in actual)) return [`${sub}: missing, expected ${JSON.stringify((expected as any)[k])}`];
            return differences((actual as any)[k], (expected as any)[k], sub);
        });
    }
    return Object.is(actual, expected)
        ? []
        : [`${path}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`];
};

/** Asserts `result` matches the saved golden for fixture `name`. */
export const expectMatchesGolden = async (
    result: ProjectionResult,
    name: string,
): Promise<void> => {
    // Round-trip through JSON so the comparison sees exactly what a golden stores.
    const actual = JSON.parse(JSON.stringify(result));
    expect(differences(actual, await loadGolden(name))).toEqual([]);
};
