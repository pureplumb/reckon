import { expect } from "bun:test";
import type { ProjectionResult } from "@/index";
import { expectClose } from "./tolerance";

/**
 * Checks the two equations every year must satisfy (architecture.md §4), with
 * taxes = 0 and reinvested = surplus:
 *   income + withdrawal + shortfall = spending + surplus
 *   endBalance = startBalance + contributions + surplus - withdrawal + growth
 * Also checks the balance never goes negative and each year starts where the
 * last one ended. Amounts are compared within the shared tolerance
 * (tests/helpers/tolerance.ts), which scales with their size.
 */
export const expectEquationsHold = ({ years }: ProjectionResult): void => {
    years.forEach((y, i) => {
        expectClose(
            y.income + y.withdrawal + y.shortfall,
            y.spending + y.surplus,
            `year ${y.year} cash equation`,
        );
        expectClose(
            y.endBalance,
            y.startBalance + y.contributions + y.surplus - y.withdrawal +
                y.growth,
            `year ${y.year} portfolio equation`,
        );
        expect(y.endBalance).toBeGreaterThanOrEqual(0);
        expect(y.shortfall).toBeGreaterThanOrEqual(0);
        expect(y.surplus).toBeGreaterThanOrEqual(0);
        if (i > 0) expect(y.startBalance).toBe(years[i - 1]!.endBalance);
    });
};
