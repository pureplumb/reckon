# Review packet: 4b. Price index

Stage 4, slice 4b ([foundations.md](design/drafts/foundations.md#4b-price-index)).
Status: complete, not committed. 232 tests pass; `bun check` clean; every
golden unchanged (not regenerated). Questions explained in [q4b.md](q4b.md).

## 1. What and why

Inflation now comes from a **price index**, `I_1 = 1, I_{n+1} = I_n × (1 + i_n)`,
built once per projection as a running product. Before, `(1 + i) ** n` was
computed in four places, each assuming inflation never changes; now stage 10's
varying inflation only changes `inflationByYear`. No output changes (a neutral
slice).

Map §5.1, decision D3. Math cards 2 (the price index) and 4 (converting to
today's dollars) in [math-background.md](design/explain/math-background.md).

## 2. Reading order

1. The spec, as tests:
   - `tests/topics/assumptions/schedule.test.ts`
   - `tests/core/indexing.test.ts`
   - `tests/topics/spending/schedule.test.ts`
2. `src/topics/assumptions/schedule.ts` and `types.ts`: `priceIndexes`,
   `inflationByYear`, `economyFor`, `EconomySlice`.
3. `src/core/indexing.ts` (`indexedAmount` replaces `rateFor`) and
   `src/core/growth.ts` (`inflationFactor` removed).
4. `src/topics/spending/schedule.ts` and `src/topics/flows/schedule.ts`: they
   take the year's index as a plain number instead of `inflationRate`.
5. `src/engine/schedule.ts`, `simulate.ts`, `result.ts`: wiring, and the
   temporary `Omit` that keeps the output unchanged.
6. The four adjusted existing tests (below), then the docs.

## 3. Worked example

projection.md's schedule table now has an index column:

| Year | Index (start → end) | Spending | ss |
|---|---|---|---|
| 1 | 1 → 1.03 | 60,000.00 | 0.00 |
| 2 | 1.03 → 1.0609 | 61,800.00 | 0.00 |
| 3 | 1.0609 → 1.092727 | 63,654.00 (60,000 × 1.0609) | 25,461.60 (24,000 × 1.0609) |
| 4 | 1.092727 → 1.125509 | 65,563.62 | 26,225.45 |

`bun run show tests/fixtures/worked.json --real` prints exactly the same table
as before this slice: that's the neutral check.

## 4. Tests added and changed

**Added**

- **Index values:** `priceIndexes` for constant, varying, zero, negative and
  empty inflation, and agreement with `(1 + i)^n` over 40 years.
- **Start and end:** `economyFor` gives each year's start and end index; in
  the schedule, each row's `end` is exactly (`toBe`) the next row's `start`.
- **Indexing modes:** `indexedAmount` for `"inflation"`, `"none"` and
  `{ rate }`.
- **Varying inflation:** spending and a flow follow a varying index: 2% then
  10% gives 61,200 then 67,320, not 60,000 × 1.06².

**Changed** (each failed after the change; none was a regression)

- **Stage 1 reference comparisons (3 tests):** they differed in the 17th
  significant digit, because the reference uses `(1 + i) ** year`. They now
  compare within the shared tolerance (decision F8).
- **Flows schedule tests:** they passed `0.03` (a rate) where the year's
  index is now expected. They now pass each year's index.
- **Schedule field list:** gains `priceIndex` and `nominalReturn`.
- **"returnRate doesn't change the schedule":** no longer true by design (the
  return is on the schedule row). Now: `startBalance` changes nothing, and
  `returnRate` changes only `nominalReturn`.

## 5. Not in this slice

- **`priceIndex` on the output row:** it joins in 4d. Until then
  `simulateYear` strips `priceIndex` and `nominalReturn`, and `ProjectionYear`
  is `Omit<ScheduleYear, keyof EconomySlice>`, so the output is unchanged.
- **An inflation sequence as input:** stage 10.
- **Real returns:** 4f. `nominalReturn` is still `returnRate`.

## 6. Questions the reviewer should be able to answer

1. Why are there `years + 1` index values?
2. Why does spending use `start` but `endBalanceReal` use `end`?
3. Why does stage 1's reference differ in the last digit, and why is that not
   a bug?
4. Why couldn't TypeScript catch the flows tests passing `0.03` as an index,
   and what caught it instead?
5. What will stage 10 have to change to support varying inflation?

## Docs updated

- `design/architecture.md`: code layout; a new "The price index" section; the
  new `buildSchedule`; the dependency-rule example.
- `design/projection.md`: principles, flow amounts, the algorithm, the
  schedule table.
- `CLAUDE.md`: the dependency-rule example.
- `design/explain/math-background.md` (and its HTML/PDF): card 2.
- `design/drafts/foundations.md`: 4b ticked.
