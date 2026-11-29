# Stage 4: Foundations

**Status:** In progress. Approved 2026-11-28 with every decision (F1–F11) as
recommended. Slices done are ticked under [Progress](#progress).
**From:** [checkpoint 1](../plan/checkpoint-1.md) (the "map"): §5.1 price
index, §5.2 ledger, §4.6 real returns, §4.1 planning age, §9.1 grouped rows,
§9.3 real totals, §9.5 disclosures, §10.4 property tests, §11 registry and
`FIELDS`. Decisions D2, D3, D4, D12, D13, D14.
**Math:** cards 2–4 (price index, Fisher, real dollars), 13–14 (conservation,
ledger), 31 (seeded generator), 36–37 (metamorphic tests, tolerance) in
[math-background.md](../explain/math-background.md).

## Problem

Stages 5–11 all lean on the same few mechanisms: inflation that can vary
by year, money that moves between many accounts, rows with many more fields,
explanations of every number, and assumptions the user should see. Today
inflation is a constant inside `(1 + i) ** n` in four places, money moves
through `deposit` and `withdrawUpTo` on one hard-coded `default` account,
rows are flat, and nothing records *why* money moved.

Building those mechanisms now, while there is one account and no tax, is
cheap and easy to verify: most of this stage changes no output at all. Done
later, each would be a rewrite inside a much larger engine.

**What this stage is not:** no new financial rules. No accounts, tax, or
income types. A plan projected after stage 4 gives the same dollars as
before, apart from the deliberate changes in slices 4d and 4f.

## Design

### 1. Code

| Where | Change | Slice |
|---|---|---|
| `tests/fixtures/`, `tests/helpers/golden.ts`, `tests/helpers/random.ts` | New: golden outputs, tolerance compare, seeded plan generator | 4a |
| `src/topics/assumptions/schedule.ts` | New: `priceIndexes`, `economyFor` (slice: `priceIndex`, `nominalReturn`) | 4b |
| `src/core/growth.ts` | `inflationFactor` removed; `amountInYear` kept for fixed-rate indexing | 4b |
| `src/topics/spending/schedule.ts`, `src/topics/flows/schedule.ts` | Take the year's price index instead of `inflationRate` | 4b |
| `src/core/ledger.ts` | New: `Node`, `Entry`, `Ledger`, `move`, `sumKind`, `trialBalance` | 4c |
| `src/core/rules.ts` | New: `RuleId` and the registry (ids and summaries in 4c; full entries in 4h) | 4c, 4h |
| `src/core/state.ts` | `deposit`, `withdrawUpTo` removed; balances only | 4c |
| all `steps.ts` | Move money only through `move` | 4c |
| `src/engine/result.ts`, `src/engine/rows.ts` | Grouped row type; `toRow` builds it from the schedule row and the year's ledger | 4d |
| `src/engine/summarize.ts` | Real totals | 4e |
| `src/topics/assumptions/` → `src/topics/economy/` | Renamed; real returns | 4f |
| `src/topics/household/` | `planningAge`, `alive`, derived horizon | 4g |
| `src/core/disclosures.ts`, `src/engine/fields.ts` | New: disclosures; `FIELDS` | 4h |
| `cli/show.ts` | Follows each shape change; `--ledger` flag (4c) | 4c, 4d, 4f |
| `design/explain/` | `ledger.md` (4c), `one-year.md` (4i) | 4c, 4i |

The dependency rule holds: the ledger and registry are in `core`, because
every topic's steps use them. `FIELDS` describes composed input and output
paths, so it's in `engine`.

### 2. Input

Two changes, both in slice 4f or later.

```ts
interface ProjectionInput {
  timeline: { startYear: number; years?: number };   // 4g: years optional with a household
  economy: Economy;                                  // 4f: was `assumptions`
  portfolio: { startBalance: number };               // unchanged until stage 5
  spending: { annual: number };                      // unchanged until stage 8
  flows?: CashFlow[];
  household?: Household;
  options?: { ledger?: boolean };                    // 4c: include each year's entries in the row (F2)
}

interface Economy {
  inflation: number;                                 // was assumptions.inflationRate; number[] in stage 10
  returns: { kind: "uniform"; real: number };        // was assumptions.returnRate (nominal)
}

interface Person {
  id: string;
  birthYear: number;
  planningAge?: number;                              // 4g: last age planned for; default F6
}
```

The nominal return each year is
`(1 + returns.real) × (1 + inflation_n) − 1` (card 3). With constant
inflation the old nominal rate `r` is the real rate `(1 + r)/(1 + i) − 1`,
which is how the fixtures are converted in 4f to prove nothing else changed.

### 3. Validation

New rules, with messages in the existing format (validation.md):

| Field | Rule | Message example | Slice |
|---|---|---|---|
| `economy.inflation` | finite, > −1 and ≤ 1 | `economy.inflation must be > -1 and <= 1 (rates are decimals: 0.05 means 5%), got 3` | 4f |
| `economy.returns.real` | same | `economy.returns.real must be > -1 and <= 1 (…), got NaN` | 4f |
| `economy.returns.kind` | `"uniform"` | `economy.returns.kind must be "uniform", got "classes"` | 4f |
| `household.people[i].planningAge` | whole number from the age at `timeline.startYear` to `LIMITS.age.max` | `household.people[0].planningAge must be a whole number from pat's age at timeline.startYear (66) to 120, got 60` | 4g |
| `timeline.years` | required without a household; when given, as today | `timeline.years is required without a household, got undefined` | 4g |

The `assumptions.*` rules and messages are removed in 4f.

### 4. Schedule

| Field | Builder | Known in advance because |
|---|---|---|
| `priceIndex: { start, end }` | `economyFor` | Inflation is an input; `start = I_n`, `end = I_{n+1}` (card 2). F1 |
| `nominalReturn` | `economyFor` | `(1 + real)(1 + i_n) − 1` |
| `alive: Record<string, boolean>` | `agesFor` (household) | `calendarYear − birthYear ≤ planningAge` |

`priceIndexes(inflation, years)` builds all `years + 1` index values once as
a running product, `I_1 = 1, I_{n+1} = I_n (1 + i_n)`. Each builder receives
its year's values as plain numbers: spending and flows take
`priceIndex.start`, and the engine passes `nominalReturn` to `grow`. This
keeps the dependency rule (no topic reads another topic's types) and means
stage 10 only changes how `i_n` is supplied.

An amount in today's dollars with `indexing: "inflation"` becomes
`amount × priceIndex.start`. With `"none"` it stays `amount`; with
`{ rate }` it stays `amount × (1 + rate)^(year − 1)`.

**Floating point.** `1.03 × 1.03 × 1.03` and `1.03 ** 3` can differ in the
last binary digit. Outputs are compared to goldens within a relative
`1e−9` (F8), never bit for bit.

### 5. Simulation

**The year steps keep their order** (architecture.md §3). What changes is
how they move money.

```ts
// core/ledger.ts
type Node = { account: string } | "household" | "world" | "market";
interface Entry { from: Node; to: Node; amount: number; kind: EntryKind; rule: RuleId; }
type EntryKind = "contribution" | "income" | "withdrawal" | "spending" | "surplus" | "growth";

/** Moves up to `amount` (≥ 0) and records it. An account can't go below 0. Returns what moved. */
move(state: SimState, ledger: Ledger, from: Node, to: Node, amount: number, kind: EntryKind, rule: RuleId): number
```

| Step | Entries it records | Rule id |
|---|---|---|
| 1. `depositContributions` | `world → account` (contribution) | `flows.contribution` |
| 3. `withdrawForSpending` | `world → household` (income) first; then `account → household` (withdrawal); then `household → world` (spending, the funded part only) | `flows.income`, `spending.withdraw`, `spending.pay` |
| 4. `reinvest` | `household → account` (surplus) | `flows.reinvest` |
| 5. `grow` | `market → account` if growth ≥ 0, else `account → market` (F4) | `portfolio.growth` |

- **Shortfall is not an entry.** It's spending that didn't happen:
  `shortfall = spending target − Σ spending entries`.
- **Row fields are sums of entries** (`sumKind(ledger, "withdrawal")`), so a
  row and its ledger can't disagree.
- **`household`, `world` and `market` carry no balance.** `household` must
  net to zero every year: what comes in is spent or reinvested.
- `simulateYear` reads only the schedule row and the state from 4b on: it no
  longer takes `assumptions`.

### 6. Equations

The two equations don't change. They become two cases of one check, the
**trial balance**: for each node, `start + Σ in − Σ out = end` (card 14).

| Node | Its trial balance is |
|---|---|
| `household` (start = end = 0) | `income + withdrawals = funded spending + surplus`, i.e. the cash equation with `shortfall` moved across |
| each account | the portfolio equation |
| all nodes | `Σ (end − start) = 0`: money is conserved |

`tests/helpers/equations.ts` gains `expectTrialBalance(row)` (when the
ledger is included) and keeps the two existing checks on the row fields.

### 7. Output

Slice 4d groups the row (map §9.1), keeping only the fields that exist now:

```ts
interface ProjectionYear {
  year: number; calendarYear: number;
  ages: Record<string, number>;
  alive: Record<string, boolean>;               // 4g
  priceIndex: { start: number; end: number };
  flows: Record<string, number>;                // each flow's scheduled amount
  cash: {                                       // the household's year: the cash equation
    spending: number;                           // target (a number until stage 8; F10)
    income: number; withdrawals: number; shortfall: number; surplus: number;
  };
  balances: {                                   // the portfolio equation; stage 5 adds `accounts`
    total: { start: number; contributions: number; reinvested: number;
             withdrawals: number; growth: number; end: number; endReal: number };
  };
  ledger?: Entry[];                             // with options.ledger
}

interface ProjectionSummary {
  endBalance: number; endBalanceReal: number;
  totalWithdrawn: number; totalShortfall: number; totalIncome: number; totalContributions: number;
  totalWithdrawnReal: number; totalShortfallReal: number;          // 4e: Σ x / priceIndex.start
  totalIncomeReal: number; totalContributionsReal: number;
  firstShortfallYear: number | null;
}

interface ProjectionResult {
  years: ProjectionYear[];
  summary: ProjectionSummary;
  disclosures: Disclosure[];                    // 4h
}

interface Disclosure { id: string; text: string; path?: string; fromYear?: number }
```

Old → new names (4d):

| Old | New |
|---|---|
| `spending`, `income`, `shortfall`, `surplus` | `cash.spending`, `cash.income`, `cash.shortfall`, `cash.surplus` |
| `withdrawal` | `cash.withdrawals` = `balances.total.withdrawals` |
| `contributions` | `balances.total.contributions` |
| `startBalance`, `endBalance`, `endBalanceReal`, `growth` | `balances.total.start`, `.end`, `.endReal`, `.growth` |
| — | `balances.total.reinvested` (= `cash.surplus` until stage 5) |

**The row is built explicitly** (`toRow` in `engine/rows.ts`) instead of
`ProjectionYear extends ScheduleYear` (F3). Architecture.md's note that "a new
schedule slice reaches the output automatically" is replaced by "each new
field is placed in a group by `toRow`".

**Disclosures in stage 4** (4h):

| id | When |
|---|---|
| `household.planningAge.default` | A person has no `planningAge`, so the default was used |
| `timeline.years.derived` | `timeline.years` was left out and the horizon came from the planning ages |

**Exports added to the public API:** `RULES`, `FIELDS`, and the types
`Entry`, `Disclosure`, `Economy`.

### 8. Breaking changes

| Slice | Change | Migration |
|---|---|---|
| 4d | Row fields grouped | The table above |
| 4f | `assumptions` → `economy`; `inflationRate` → `inflation`; nominal `returnRate` → real `returns.real` | `returns: { kind: "uniform", real: (1 + returnRate)/(1 + inflationRate) − 1 }` |

Everything else is additive. There are no outside callers; `cli/` and the
tests are migrated in the same slice.

### 9. Decisions

Approved 2026-11-28: each as recommended (F5 is a recorded departure from
the map: `birthMonth` moves to stage 7).

- **F1. Price index on the row.** (a) `priceIndex: { start, end }`; (b) one
  number, with `end` computed where needed. *Recommend* **a**: card 4's
  off-by-one-year trap is avoided by naming both moments.
- **F2. Ledger in the output.** (a) opt-in, `options.ledger: true`; (b)
  always. *Recommend* **a**: a 40-year row set grows ~10×, and Monte Carlo
  (stage 10) wants it off. The tests and `cli --ledger` turn it on.
- **F3. How rows are built.** (a) explicitly by `toRow`; (b) keep
  `extends ScheduleYear` and spread the groups. *Recommend* **a**: grouping
  means choosing a home for each field, which should be visible in one place.
- **F4. Negative amounts.** (a) every entry's `amount ≥ 0`, with direction
  carrying the sign (a loss is `account → market`); (b) signed amounts.
  *Recommend* **a**: "from" and "to" always mean what they say.
- **F5. `birthMonth`** (a departure from map §4.1). (a) add it now, unused;
  (b) add it in stage 7, where Social Security's months first need it.
  *Recommend* **b**: an input nothing reads can't be tested or explained,
  and adding an optional field later isn't breaking. If chosen, record the
  departure in `decisions.md` at close.
- **F6. Default `planningAge`.** 95, or the person's current age if they're
  already older. *Recommend* that rule, disclosed.
- **F7. What `alive: false` does in stage 4.** (a) nothing yet: it's
  reported, and flows continue (the survivor rules are stage 7); (b) stop a
  person's flows after their planning age. *Recommend* **a**: (b) is half a
  survivor rule (a pension's survivor fraction would be wrong). Documented in
  projection.md and on the field.
- **F8. Golden tolerance.** Relative `1e−9`, with an absolute floor of
  `1e−6` dollars. *Recommend* as stated (card 37).
- **F9. Where the registry and `FIELDS` live.** `core/rules.ts` (topics use
  rule ids) and `engine/fields.ts` (it knows the composed types); both
  exported. *Recommend* as stated.
- **F10. `cash.spending` stays a number** until stage 8 makes it
  `{ essential, discretionary }`. *Recommend* yes: an object with one field
  now would be a guess at stage 8's design.
- **F11. Rename `assumptions` to `economy` now**, together with real returns
  in 4f, as the map says. *Recommend* yes: the slice is breaking anyway, and
  the group gains `returns` and later `planningRate`.

## Slices

Each slice follows [Building a stage](../README.md#building-a-stage). Lines
are rough `src/` sizes. "Neutral" means every golden output is unchanged
within F8's tolerance.

### Progress

- [x] 4a. Goldens and the property-test helper (2026-11-28)
- [x] 4b. Price index (2026-11-29)
- [ ] 4c. Ledger and `move`
- [ ] 4d. Grouped rows *(breaking: output)*
- [ ] 4e. Real summary totals
- [ ] 4f. `economy` and real returns *(breaking: input)*
- [ ] 4g. Planning age, `alive`, derived horizon
- [ ] 4h. Rule registry, `FIELDS`, disclosures
- [ ] 4i. The one-year walkthrough, and close

### 4a. Goldens and the property-test helper

*Neutral. Tests only, ~0 lines of `src/`.*

- Fixtures in `tests/fixtures/`: the four `cli/examples/*.json`, both worked
  examples in projection.md, the couple example from stage 3, and a
  depletion case. Their current outputs are saved as `*.golden.json`.
- `tests/helpers/golden.ts`: `expectMatchesGolden(result, name)` within F8's
  tolerance; `bun run golden:update` rewrites goldens, and is only run on
  purpose.
- `tests/helpers/random.ts`: a seeded generator (mulberry32, card 31) and
  `randomPlan(seed)` producing valid inputs (balances, rates, flows by year
  and age, one- and two-person households). `tests/engine/properties.test.ts`
  runs 500 seeds through the equations check; a failure prints its seed.
- **Worked example:** `bun run show tests/fixtures/worked.json` prints the
  projection.md table.
- **Reviewer questions:** What would a refactor have to get wrong for a
  golden to fail but the equations to pass? Why does a property failure
  print its seed? Why is the tolerance relative?

### 4b. Price index

*Neutral. ~60 lines. Cards 2 and 4.*

- `priceIndexes` and `economyFor` in `topics/assumptions/schedule.ts`; the
  `priceIndex` and `nominalReturn` slice.
- `spendingFor` and the flows builder take `priceIndex.start`;
  `endBalanceReal = endBalance / priceIndex.end`; `grow` takes the row's
  `nominalReturn` (equal to `returnRate` until 4f).
- `inflationFactor` removed from `core/growth.ts`.
- **Tests:** `priceIndexes(0.03, 3)` → `[1, 1.03, 1.0609, 1.092727]`; a
  hand-made varying sequence through `priceIndexes` (the input still takes a
  number, but the builder is tested on an array); goldens unchanged.
- **Worked example:** the schedule table in projection.md, now with a
  `priceIndex` column.
- **Reviewer questions:** Why are there `years + 1` index values? Why does
  `endBalanceReal` divide by `end` and spending by `start`? What will
  stage 10 have to change here?

### 4c. Ledger and `move`

*Neutral. ~150 lines. Cards 13–14.*

- `core/ledger.ts` and the stage 4 rule ids in `core/rules.ts`; every step
  moves money with `move`; row values computed with `sumKind`.
- `options.ledger` adds the entries to each row (additive: no golden
  changes with it off).
- `cli/show.ts --ledger` prints each year's entries under its row.
- `design/explain/ledger.md`: nodes, entries, the trial balance, and why
  shortfall isn't an entry.
- **Tests:** `move` caps at the balance and never at `world`; the trial
  balance on every fixture and every property seed; a deliberately broken
  step (moving surplus to `world`) fails the trial balance but would pass a
  total-only check, kept as a test of the test.
- **Worked example:** `bun run show tests/fixtures/worked.json --ledger`,
  year 3: six entries that sum to both equations.
- **Reviewer questions:** Why can `move` create no money? Where does a
  negative return go? Why does the `household` node always end at zero?

### 4d. Grouped rows *(breaking: output)*

*~80 lines.*

- `engine/rows.ts` `toRow`; the new `ProjectionYear`; `summarize`,
  `equations.ts`, `cli/show.ts` and the tests follow.
- Goldens migrated by a one-off script using the old → new table, and
  reviewed as values: every number in every golden is unchanged, only its
  path.
- projection.md (output and examples) and architecture.md §5 updated.
- **Reviewer questions:** Why are withdrawals in both `cash` and `balances`?
  Which group will stage 5's per-account balances go in? What tells you
  `reinvested` and `surplus` will differ in stage 5?

### 4e. Real summary totals

*Additive. ~30 lines. Card 4.*

- `total…Real = Σ x / priceIndex.start` for each total.
- **Tests:** with 0% inflation, each real total equals its nominal one; the
  metamorphic check (card 36): inflation `i` with every flow indexed vs
  inflation 0, at the same real return, gives identical real totals (needs
  4f's real returns, so it's added in 4f).
- **Reviewer question:** why is a nominal total over 30 years misleading?

### 4f. `economy` and real returns *(breaking: input)*

*~90 lines. Card 3.*

- `topics/assumptions/` renamed `topics/economy/`; the new `Economy` type,
  validation and messages; `nominalReturn = (1 + real)(1 + i) − 1`.
- Fixtures converted with `real = (1 + r)/(1 + i) − 1`: **goldens
  unchanged**, which proves the conversion. Then the worked examples in
  projection.md change to round real rates (2% real at 3% inflation), with
  new tables generated from new fixtures.
- **Tests:** each validation rule and message; the real-terms invariance
  test from 4e; `real = 0` keeps the real balance flat when nothing moves
  (the current "return equals inflation" test, restated).
- **Reviewer questions:** Why is 5% nominal at 3% inflation not 2% real? Why
  did converting the fixtures leave the goldens unchanged? What would break
  if returns stayed nominal when inflation varies?

### 4g. Planning age, `alive`, derived horizon

*Additive. ~80 lines.*

- `planningAge` with its default (F6), `alive` on the schedule row,
  `timeline.years` derived from the last planning age when left out.
- projection.md: `alive` is reported only; deaths don't change any flow
  until stage 7 (F7).
- **Tests:** validation rules; `alive` flips the year after the planning
  age; derived horizon for one and two people; an explicit `years` past both
  deaths still projects.
- **Reviewer questions:** In which calendar year is someone born in 1960
  with `planningAge: 95` last alive? Why doesn't the pension stop?

### 4h. Rule registry, `FIELDS`, disclosures

*Additive. ~200 lines, mostly data.*

- Each `RULES` entry: title, plain summary, formula, `explain` template,
  source ("Reckon convention" for all of stage 4's), code path, tests.
- `FIELDS`: label, plain description, unit (`dollars-today`,
  `dollars-nominal`, `rate`, `index`, `age`, `year`, `flag`), for every input
  and output path.
- `result.disclosures` with the two stage 4 disclosures.
- **Coverage tests** (the comprehension-debt guards): every rule id used in
  any fixture's ledger is in `RULES`; every `RULES.code` file exists; every
  path in a fully populated input and result has a `FIELDS` entry; every
  disclosure id is documented in projection.md.
- **Reviewer questions:** What fails if a stage 5 step uses a new rule id
  without a registry entry? Is a disclosure a warning?

### 4i. The one-year walkthrough, and close

*Docs.*

- `design/explain/one-year.md`: year 3 of the worked example, step by step:
  the schedule row, each entry, each equation, each field, linking the
  registry and the math cards.
- Close: reference docs complete (projection.md, validation.md,
  architecture.md), this draft condensed into `decisions.md` (with F5's
  departure if chosen), draft deleted, roadmap updated, tag `v0.4.0`.
- **Final review:** the reviewer walks `one-year.md` with
  `bun run show tests/fixtures/worked.json --ledger` open, and predicts
  year 4 before printing it.

## Changes to reference docs

| Doc | Changes | Slice |
|---|---|---|
| projection.md | Price index in principles and algorithm; output types and examples; `economy`; `alive`; summary real totals; disclosures | 4b, 4d–4h |
| validation.md | `economy.*` rules replace `assumptions.*`; `planningAge`; optional `timeline.years` | 4f, 4g |
| architecture.md | Code layout (`ledger.ts`, `rules.ts`, `rows.ts`, `fields.ts`, `topics/economy/`); §3 money moves only through `move`; §4 the trial balance; §5 grouped output and `toRow` | 4c, 4d, 4f, 4h |
| README.md (root) | Example input and output | 4d, 4f |
