import { expect } from "bun:test";

/**
 * When two computed amounts count as equal (stage 4 decision F8; math card 37).
 * Floating point makes `1.03 * 1.03 * 1.03` and `1.03 ** 3` differ in the last
 * binary digit, so money is compared within a tolerance, never bit for bit:
 * relative 1e-9 (one part in a billion), with an absolute floor of 1e-6 dollars
 * for amounts near zero.
 */
export const RELATIVE = 1e-9;
export const ABSOLUTE = 1e-6;

export const within = (actual: number, expected: number): boolean => {
    if (Object.is(actual, expected)) return true; // also NaN === NaN, ±Infinity
    const scale = Math.max(Math.abs(actual), Math.abs(expected));
    return Math.abs(actual - expected) <= Math.max(ABSOLUTE, RELATIVE * scale);
};

/** Asserts `within`, naming what was compared when it fails. */
export const expectClose = (
    actual: number,
    expected: number,
    label: string,
): void => {
    if (!within(actual, expected)) {
        // A failing expect with both values, prefixed by what was compared.
        expect(`${label}: ${actual}`).toBe(`${label}: ${expected}`);
    }
};
