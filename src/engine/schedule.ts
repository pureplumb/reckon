import type { EconomySlice } from "../topics/assumptions/types";
import type { FlowsSlice } from "../topics/flows/types";
import type { HouseholdSlice } from "../topics/household/types";
import type { SpendingSlice } from "../topics/spending/types";
import type { YearRef } from "../topics/timeline/types";
import type { ProjectionInput } from "./input";

import {
    economyFor,
    inflationByYear,
    priceIndexes,
} from "../topics/assumptions/schedule";
import { flowForYear } from "../topics/flows/schedule";
import { agesFor, birthYearsOf } from "../topics/household/schedule";
import { spendingFor } from "../topics/spending/schedule";
import { projectionYears } from "../topics/timeline/schedule";

export type ScheduleYear =
    & YearRef
    & EconomySlice
    & SpendingSlice
    & FlowsSlice
    & HouseholdSlice;

export const buildSchedule = (input: ProjectionInput): ScheduleYear[] => {
    const birthYears = birthYearsOf(input.household); // {} when there's no household
    // Built once: a running product over the years (math card 2)
    const indexes = priceIndexes(
        inflationByYear(input.assumptions, input.timeline.years),
    );

    return projectionYears(input.timeline).map((yref) => {
        const economy = economyFor(input.assumptions, indexes, yref);
        return {
            ...yref,
            ...economy, // priceIndex, nominalReturn
            ...spendingFor(input.spending, economy.priceIndex.start),
            ...flowForYear(
                input.flows ?? [],
                yref,
                input.timeline,
                economy.priceIndex.start,
                birthYears,
            ),
            ...agesFor(input.household, yref),
        };
    });
};
