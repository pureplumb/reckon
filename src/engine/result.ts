import type { EconomySlice } from "../topics/assumptions/types";
import type { ScheduleYear } from "./schedule";

// The row is the schedule row plus what the simulation adds, minus the
// economy slice, which joins the output when slice 4d groups the row.
export interface ProjectionYear extends Omit<ScheduleYear, keyof EconomySlice> {
    startBalance: number;
    withdrawal: number; // actual amount taken (capped at available balance)
    shortfall: number; // spending the portfolio couldn't cover: target - withdrawal
    surplus: number; // income above spending, reinvested
    growth: number; // investment return earned this year
    endBalance: number; // nominal
    endBalanceReal: number; // in today's dollars: endBalance / (1 + inflation)^year
}

export interface ProjectionSummary {
    endBalance: number;
    endBalanceReal: number;
    totalWithdrawn: number;
    totalShortfall: number;
    totalIncome: number;
    totalContributions: number;
    firstShortfallYear: number | null; // first year with shortfall > 0, else null
}

export interface ProjectionResult {
    years: ProjectionYear[];
    summary: ProjectionSummary;
}
