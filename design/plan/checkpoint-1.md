# Checkpoint Design 1: A Complete Design for Reckon

**Status:** Approved 2026-11-28: every recommendation in
[§15](#15-decisions-to-approve) (D1–D17) as written. This is the frozen map
the stage drafts are written from; it isn't edited to track the code. A
stage draft that departs from it says so and why, and the departure is
recorded in [decisions.md](../decisions.md).
**Written:** 2026-11-28, against `stage3` (stages 0–3 built, 198 tests passing).
**Companion:** [math-background.md](../explain/math-background.md) explains
every equation used here.
**Answers:** [checkpoint-1-brief.md](checkpoint-1-brief.md).

This report reviews the current design, proposes the complete design for the
library, answers the two questions in the checkpoint (one return rate or many;
VPW and a discretionary floor), and ends with a revised roadmap and a list of
decisions to approve. Every formula that the design relies on is either proved
here or turned into a test that would catch it being wrong. The numbers in the
worked examples were computed, not estimated (the script is in
[Appendix A](#appendix-a-how-the-numbers-were-checked)).

---

## Contents

1. [Summary](#1-summary)
2. [Review of the current design](#2-review-of-the-current-design)
3. [Principles](#3-principles)
4. [The balance sheet: the complete input](#4-the-balance-sheet-the-complete-input)
5. [The engine: one year, step by step](#5-the-engine-one-year-step-by-step)
6. [Returns: one rate or many?](#6-returns-one-rate-or-many)
7. [Spending policy: VPW and the discretionary floor](#7-spending-policy-vpw-and-the-discretionary-floor)
8. [Married households and the survivor years](#8-married-households-and-the-survivor-years)
9. [Output: rows, the balance sheet, metrics and explanations](#9-output-rows-the-balance-sheet-metrics-and-explanations)
10. [Verification: how we know it's right](#10-verification-how-we-know-its-right)
11. [Explainers and user documentation](#11-explainers-and-user-documentation)
12. [Where Reckon can beat the popular tools](#12-where-reckon-can-beat-the-popular-tools)
13. [Known simplifications](#13-known-simplifications)
14. [Revised roadmap](#14-revised-roadmap)
15. [Decisions to approve](#15-decisions-to-approve)
- [Appendix A: how the numbers were checked](#appendix-a-how-the-numbers-were-checked)
- [Appendix B: sources to cite in the rule registry](#appendix-b-sources-to-cite-in-the-rule-registry)

---

## 1. Summary

**Keep what's there.** The schedule/simulate split, the topic folders with the
one-way dependency rule, the two yearly equations checked on every row, and
the draft → reference → decisions doc cycle are all sound and should carry
through to 1.0. Nothing below asks to undo them.

**Positioning.** Reckon should be *the verifiable retirement engine*: a pure
simulator (not an optimizer, as [learn-owl.md](../research/learn-owl.md) concluded) where
every dollar in every year can be traced to a rule, a source, and a test.
That is the gap in today's tools: they are mostly opaque, and the places they
are known to be wrong (bond ladders, the survivor "widow's penalty", IRMAA's
two-year lag, unindexed tax thresholds) are exactly the places a traceable
engine can show its work.

**The main proposals:**

| # | Proposal | Why |
|---|---|---|
| 1 | **A ledger.** Every money movement in a year is an entry (`from`, `to`, `amount`, `rule`). Row fields are sums of entries, and the two equations become a trial balance per node. | One mechanism gives correctness checks, per-account equations, and plain-language explanations of every number. |
| 2 | **A price index sequence from now on.** Inflation becomes a per-year index on the schedule, even while it's constant. | Stage 7 (varying inflation) otherwise rewrites `growth.ts`, every indexed flow, tax thresholds and `endBalanceReal`. Cheap now, expensive later. |
| 3 | **Returns belong to asset classes, not accounts.** Default: one conservative real rate for all market assets (the MaxiFi stance). Ladders, cash and annuities carry their own contractual rates. | Per-account rates silently embed an asset-location bet worth ~23% of the final balance in the example in §6. |
| 4 | **Ladders are first-class.** A bond or TIPS ladder is defined by its rungs and yield; its balance is *derived* (present value of remaining rungs). | Exact by construction: it can't run short, and the RMD balance is right. Replaces the draft's `returnRate` + `Distribution` workaround. |
| 5 | **Spending as a floor plus upside.** Essential spending is a floor, funded first by guaranteed income and ladders. Discretionary spending is set by an amortization rule (VPW/ABW) on what's left. | VPW alone can't give a floor; a floor alone ignores markets. Together they turn "probability of ruin" into "how much discretionary spending moves", which people can act on. |
| 6 | **The tax solve by bisection, with a proof of convergence.** | The draft's fixed-point loop converges but has no bound; bisection does (31 passes to the cent on $10M), and cliffs (IRMAA) turn out not to be in-year at all. |
| 7 | **Real survivor modelling.** Planning age per person, the year of first death, filing status, Social Security survivor switch, pension survivor fraction, IRA spousal rollover, lower survivor spending. | The survivor's higher tax and IRMAA on less income is the most common thing popular tools miss for couples. |
| 8 | **Explanations and docs as data.** A rule registry (id, plain summary, formula, source), field metadata, and a glossary exported from the library; `explain(result, year, field)` built from the ledger. Tests fail if a rule has no doc. | Kills comprehension debt for contributors and gives the consuming app tooltips that can't drift from the engine. |
| 9 | **A verification suite beyond examples.** Closed-form identities, metamorphic tests (scaling, real-terms invariance), seeded property tests, golden cases from IRS/SSA worked examples, and a differential oracle. | The checkpoint asks to *prove* proposals sound. These are the proofs, made executable. |

**On the two questions:**

- **One rate or many?** One conservative real rate for all market assets by
  default, yes. But not one rate for *everything*: a TIPS ladder has a known
  yield, and forcing the market rate onto it is wrong from year 2 (stage 6
  draft, decision 4). Per-asset-class rates are an opt-in for scenario work.
  Separately, the *planning rate* used to value future income and set spending
  should default to the safe (TIPS) real yield. Details in §6.
- **VPW?** Yes, as the upside half of a floor-and-upside spending policy. VPW
  never fails by construction (it can't withdraw more than the balance), so it
  answers "how much discretionary spending can this portfolio support?", not
  "what's my floor?". The floor comes from guaranteed income plus a ladder. Run
  VPW at the safe rate and you get a *secure* discretionary amount; at the
  expected rate, an *expected* one. Showing both is new to consumer tools.
  Details and proof in §7.

---

## 2. Review of the current design

### What's strong

- **Purity and determinism.** Plain data in and out, no clock or randomness.
  This is what makes Monte Carlo, search and testing cheap later.
- **Schedule vs simulate.** The rule "known in advance goes in the schedule"
  is exactly the line an advisor's spreadsheet draws between the plan and the
  balances. It also lets Monte Carlo build once and simulate many times.
- **Two equations on every row.** This is the single most valuable test idea
  in the repo. It generalizes (see the ledger, §5.2).
- **Validation philosophy.** "The library guards the math; the client owns
  the experience" is right, and the message format is consistent and tested.
- **Docs discipline.** Reference docs that match code, drafts, and a condensed
  decisions log. Few projects this size have it.
- **The stage 6 draft and the Owl review** already identify the hard parts:
  the gross-up circularity, unindexed thresholds, cost basis, RMD
  aggregation, wages vs contributions, and the TIPS ladder failure mode of
  commercial tools.

### Gaps against the checkpoint's goals

| Gap | Effect today | Where fixed |
|---|---|---|
| Inflation is a constant inside `(1 + i) ** n` in `core/growth.ts` | Varying inflation (stage 7) touches every topic | §5.1, stage 4 |
| No per-account equations or audit trail | A bug moving money between two accounts nets to zero and passes the total equation | §5.2 |
| `returnRate` per account is the draft's leaning | Asset-location illusion; ladder needs a fudge rate | §6 |
| Ladder modelled as account + distribution + withdrawal-order exclusion | Three things the caller must keep consistent; can run short | §4.3 |
| No taxes on taxable-account yield (dividends, interest) | Taxable accounts look as good as Roth until sold. Bond funds in taxable are badly overstated | §5.6 |
| Spending is one number | No floor, no guardrails, no survivor drop, no debts, no healthcare | §4.5, §7 |
| No mortality | Couples can't be modelled past the first death, which is where the tax surprises are | §8 |
| Fixed-point tax loop with "a pass limit and a tolerance" | No proof of how many passes; cliffs "may bounce" | §5.5 |
| Summary totals are nominal sums across decades | `totalWithdrawn` adds 2026 dollars to 2056 dollars | §9.3 |
| Defaults are silent (cost basis = balance; tables extrapolated) | Users can't tell what the engine assumed for them | §9.5 |
| No user-facing docs | The app has to write its own explanations, which will drift | §11 |

### Smaller notes on the code

- `core/state.ts` hard-codes `default`. The ledger's `move(state, from, to,
  amount, rule)` replaces `deposit` and `withdrawUpTo` with one primitive that
  can't create or destroy money (§5.2).
- `simulateYear` takes `assumptions` for `returnRate` and inflation. Both
  should come from the schedule row (`s.priceIndex`, `s.returns`), so
  `simulate` reads only the row and the state, which is also what stage 7
  needs.
- `checkpoint.md`, `learn-owl.md` and `cli/` are untracked. `learn-owl.md` is
  referenced from `design/`; it belongs in `design/research/` and in git.

---

## 3. Principles

The existing principles stay. These are added:

1. **Every number has a reason.** Each money movement carries a rule id. Each
   rule has a plain summary, a formula, and a source (IRS publication, SSA
   rule, statute, or "Reckon convention"). Nothing moves without one.
2. **Conservative by default, honest about it.** Where a choice must be made
   (timing, rates, a default cost basis), pick the conservative side and list
   it in the result's `disclosures` (§9.5).
3. **Real dollars for people, nominal dollars for law.** Users think in
   today's dollars; tax law is written in nominal dollars, some indexed and
   some not. The engine computes in nominal and reports both.
4. **A simulator with policies, not an optimizer.** Decisions (withdrawal
   order, conversions, claiming age, spending rule) are *policies*: small,
   named parameter sets the caller chooses or searches over. The engine never
   searches.
5. **Data, not dependencies.** Tax tables, RMD tables, Social Security
   factors and the glossary are typed data files in the repo, each with a
   source citation and a table year. No runtime packages.
6. **Two tests for every rule:** an example from the source (an IRS worked
   example where one exists) and an invariant that would catch the rule being
   wired in wrong.

---

## 4. The balance sheet: the complete input

The input describes the household's economic balance sheet: what they own,
what they'll receive, what they'll spend and owe, and the rules they'll
follow. It keeps the grouped-by-topic shape.

```ts
interface PlanInput {
  timeline:  { startYear: number; years?: number };      // years defaults to the last planning age
  household: Household;                                   // now required
  economy:   Economy;                                     // was `assumptions`
  accounts:  Account[];                                   // was `portfolio.startBalance`
  income?:   Income[];
  expenses:  Expense[];                                   // was `spending.annual`
  debts?:    Debt[];
  events?:   OneOff[];                                    // a home sale, a car, an inheritance
  policy?:   Policy;                                      // withdrawal, conversions, spending rule
  tax?:      TaxInput;
}
```

`household` becomes required: RMDs, Medicare, Social Security and filing
status all need ages, and nearly every real plan has them. This is a
breaking change, and the right moment for it (stage 3 decision 3 said to
revisit at stage 6).

### 4.1 Household

```ts
interface Household {
  people: Person[];                 // 1 or 2
  residence?: StateTaxProfile;      // §4.8
}

interface Person {
  id: string;
  birthYear: number;
  birthMonth?: number;              // 1–12; enables 59½, 70½, SS FRA months, Medicare month
  planningAge?: number;             // last age planned for; default 95. Dies at the end of that year
}
```

- `birthMonth` is optional, so it isn't breaking. Without it, half-year ages
  use the conservative reading (59½ = the calendar year you turn 60), as the
  stage 6 draft leaned.
- `planningAge` gives each person an `alive` flag per year on the schedule,
  as the roadmap's open question asked, so every topic reads one fact. The
  horizon defaults to the last death; `timeline.years` remains an override.

### 4.2 Accounts

The tax wrapper and what's inside are separate questions. An account has a
**type** (tax rules) and **holds** one kind of asset (return rules):

```ts
interface Account {
  id: string;
  type: "taxable" | "traditional" | "roth" | "hsa";
  owner: string | "joint";          // "joint" only for taxable; traditional/Roth/HSA are individual
  holds: Market | Ladder | Cash;
}

interface Market {
  kind: "market";
  balance: number;
  allocation?: Record<string, number>; // asset-class weights summing to 1; default: the economy's default class
  costBasis?: number;                  // taxable only; default = balance (disclosed)
  yield?: { ordinary: number; qualified: number }; // taxable only: annual distributions as a share of balance
}

interface Cash { kind: "cash"; balance: number; rate?: number /* nominal; default 0 */ }

interface Ladder { kind: "ladder"; /* §4.3 */ }
```

A household that has an IRA holding both a fund and a ladder enters two
accounts with the same owner and type. RMDs aggregate across all of an
owner's traditional accounts, as the draft decided.

Contributions name their account: `{ type: "contribution", account: "pat-401k", … }`.

### 4.3 Bond and TIPS ladders

A ladder is defined by what it pays, not by a balance and a guessed return:

```ts
interface Ladder {
  kind: "ladder";
  rungs: { fromYear: number; toYear: number; amount: number }; // or an explicit list per year
  indexed: boolean;          // true: TIPS (amount in today's dollars, grows with the price index)
                             // false: nominal Treasuries/CDs (amount in nominal dollars)
  yield: number;             // real yield if indexed, nominal if not
  cost?: number;             // what was paid; checked against the derived value (see below)
}
```

**The balance is derived.** At the start of year `n`, before that year's rung
is paid, the ladder is worth the present value of its remaining rungs at its
yield:

```
B_n = Σ_{k ≥ n} P_k / (1 + y)^(k − n)
```

(in real terms for TIPS, multiplied by the price index for the nominal
balance). Each year the rung `P_n` is paid out and the rest grows at `y`.

**Proof that this is self-consistent.** `B_n − P_n = Σ_{k > n} P_k (1+y)^−(k−n)`.
Multiply by `(1 + y)`: `Σ_{k > n} P_k (1+y)^−(k−n−1) = B_{n+1}`. So the
recurrence `B_{n+1} = (B_n − P_n)(1 + y)` holds every year, the account obeys
the ordinary portfolio equation (growth = `(B_n − P_n) × y`), and after the
last rung `B = 0` exactly. With varying inflation (stage 7) the real recurrence
is unchanged and the nominal one picks up each year's realized inflation,
which is what a TIPS ladder actually does.

**Check on the draft's example:** 15 rungs of $40,000 real at 2% cost
`40,000 × ä(2%, 15) = $524,249.95`, matching the draft, and the recurrence
ends at `4.5 × 10⁻¹⁰` (floating-point zero).

What this removes:

- The ladder can't "run short". The draft's decision 11 sub-case goes away.
- No fudge `returnRate`; the yield is the yield.
- Other spending can't sell rungs: the ladder isn't in any withdrawal order.
- The RMD sees the right balance: present value at the ladder's yield is its
  market value while rates don't change (disclosed as an assumption).

If `cost` is given and differs from the derived `B_1` by more than 0.5%, the
engine still uses the derived value and lists the difference in
`disclosures`; a mismatch usually means the yield was entered wrong.

**RMD above the rung.** If an owner's RMD exceeds the ladder payout plus
other traditional withdrawals, the extra comes from the owner's market
traditional accounts first, then from the ladder by selling every remaining
rung pro rata (each rung's amount scaled down by the same factor). The
recurrence still holds after the sale. This is rare for ladders under 20
years; it's decision D9.

The tax treatment follows the account `type`: in a traditional IRA the whole
rung is ordinary income; in a Roth, none of it; in a taxable account, the
interest (`B × y` for nominal ladders, plus the yearly inflation accrual for
TIPS, the "phantom income") is taxed each year and principal isn't.

### 4.4 Income

Each kind is its own variant with only the fields it needs, because the rules
differ (taxability, COLA, survivor):

```ts
type Income = SocialSecurity | Pension | Annuity | Wages | OtherIncome;

interface SocialSecurity {
  type: "socialSecurity"; id: string; person: string;
  pia: number;                     // primary insurance amount at full retirement age, today's dollars (from the SSA statement)
  claim: { age: number; month?: number };  // 62–70
  // spousal and survivor benefits are worked out from the other person's record automatically
  cut?: { fromYear: number; factor: number }; // optional stress test, e.g. trust-fund depletion
}

interface Pension {
  type: "pension"; id: string; person: string;
  amount: number;
  dollars: "today" | "atStart";    // "atStart": the nominal amount at the first payment (how pension statements quote it)
  start: { age: number } | { year: number };
  cola: Cola;                       // "none" | "inflation" | { rate } | { inflationCap } | { inflationMinus }
  survivorFraction?: number;        // 0–1; the spouse's share after the owner's death. Default 0
  taxable?: { federal: number; stateExempt?: boolean }; // share taxable; default fully taxable, state per profile
  preset?: "military" | "federalCsrs" | "federalFers"; // fills cola, survivor and state exemption defaults
}

interface Annuity { /* like Pension, plus optional `premium` from an account at start */ }
interface Wages  { type: "wages"; id: string; person: string; amount: number; toAge: number; growth: Cola }
interface OtherIncome { type: "other"; id: string; amount: number; taxAs: "ordinary" | "qualified" | "none"; /* dates, indexing */ }
```

- **Social Security.** The engine applies the claiming factors (5/9% per month
  for the first 36 months early, 5/12% after; 2/3% per month delayed to 70),
  the full retirement age by birth year, the spousal benefit (up to 50% of the
  other's PIA, reduced if early, no delayed credits, only once the other has
  filed), and the survivor switch (the larger of own and the deceased's
  benefit, with the 82.5% floor when the deceased claimed early). The COLA
  follows the price index (CPI-W in reality; disclosed). The earnings test is
  out of scope: it's mostly a timing shift, and a planning tool should advise
  not claiming early while working instead.
- **Military retirement** is a pension preset: full COLA, Survivor Benefit Plan
  default 55% of the base, and exempt from tax in the states that exempt it
  (via the state profile). VA disability is `OtherIncome` with `taxAs: "none"`.
- **`dollars: "atStart"` with a COLA** grows from the first payment:
  `amount × (1 + c)^(year − startYear)`. This is the stage 2 decision 5
  follow-up. A fixed pension (`cola: "none"`) is the same nominal amount every
  year, and the output's `Real` columns show its erosion.
- **Wages are net of pre-tax contributions**, as the draft leaned (decision
  8a), so a 401(k) contribution isn't counted twice.

### 4.5 Expenses, debts and events

```ts
interface Expense {
  id: string;
  category: "essential" | "discretionary";
  label?: "housing" | "healthcare" | "travel" | "care" | "other"; // display only
  amount: number;                   // today's dollars
  indexing?: Indexing;              // default "inflation"
  dates?: FlowDates;                // fromYear/toYear/fromAge/toAge, as today
  survivor?: number;                // multiplier after the first death; default 1 (see §8)
  shape?: "flat" | "smile";         // optional real-spending profile (roadmap open question)
}

interface Debt {
  id: string; kind: "mortgage" | "loan";
  balance: number; rate: number;    // nominal
  payment?: number; termYears?: number;  // one of the two
  category?: "essential";           // payments are essential spending
}

interface OneOff {
  id: string; when: { year: number } | { person: string; age: number };
  amount: number; direction: "in" | "out";
  account?: string;                 // where an inflow lands; default the taxable account
  tax?: "none" | "ordinary" | { gain: number }; // e.g. a home sale with its excluded gain
}
```

- **Debt payments are nominal.** A mortgage is a level nominal payment
  `P × r / (1 − (1 + r)^−n)` until payoff; its real cost falls each year.
  ($250k at 6.5% over 15 years is $26,588.20 a year; in year 15 at 2.5%
  inflation that's $18,817 in today's dollars.) Modelling it as an
  inflation-indexed expense, as most people would with `spending.annual`,
  overstates late spending. Remaining debt appears on the balance sheet as a
  liability. The schedule computes the whole amortization (known in advance).
- **Healthcare** has two engine-computed parts in the `healthcare` topic:
  Medicare Part B and Part D premiums from 65 (base premiums are table data,
  indexed), and IRMAA surcharges from MAGI two years earlier. Everything else
  (pre-65 insurance, Medigap, out-of-pocket) is an ordinary `Expense` with
  `label: "healthcare"`. ACA premium credits are out of scope at first (§13).
- `spending.annual` becomes one essential `Expense`. A shim keeps old inputs
  working for one stage, then is removed.

### 4.6 Economy

```ts
interface Economy {
  inflation: number | number[];             // per year; a single number is constant
  returns: ReturnModel;                     // §6
  planningRate?: number;                    // real rate for present values and spending policy; default: the safe real rate
}

type ReturnModel =
  | { kind: "uniform"; real: number }                                   // default
  | { kind: "classes"; classes: Record<string, { real: number | number[] }>; default: string };
```

Rates for market assets are **real**, and the nominal return each year is
`(1 + real)(1 + inflation_n) − 1`. That keeps returns and inflation
consistent automatically when inflation varies, which is the stage 7 issue
the roadmap raised for TIPS but which applies to every asset.

### 4.7 Policy

```ts
interface Policy {
  withdrawal?:  { kind: "order"; order: string[] }    // account ids; default taxable → traditional → Roth
              | { kind: "proportional" }
              | { kind: "fillBracket"; bracket: number; then: string[] }; // draw traditional up to a bracket top, then the order
  conversions?: { kind: "fillBracket"; bracket: number; untilAge: number; stayUnderIrmaaTier?: number }
              | { kind: "fixed"; amounts: { year: number; amount: number }[] };
  spending?:    { kind: "fixed" }                     // default: spend the expenses as given
              | { kind: "guardrails"; /* §7.5 */ }
              | { kind: "floorUpside"; upside: { rate: "planning" | "expected" | number; horizon?: "planningAge" | number } };
  surplus?:     { to: string };                       // where surplus is reinvested; default the first taxable account
}
```

These are the "policy parameters" the Owl review recommended: small,
explicit, and searchable by a caller.

### 4.8 Tax input

```ts
interface TaxInput {
  priorMagi?: [number, number];     // MAGI for startYear−2 and startYear−1, for the first two IRMAA years
  federal?: { overrides?: Partial<FederalParams> }; // replace any table value
  extrapolate?: "inflation" | "hold"; // tax years past the last table; default "inflation" (draft decision 7a)
}

interface StateTaxProfile {
  name?: string;                    // display only
  brackets: { upTo: number; rate: number }[] | { flat: number };
  standardDeduction?: number;
  exempt?: ("socialSecurity" | "military" | "pension" | "ira")[];
  pensionExclusion?: number;        // e.g. a fixed per-person exclusion
  indexed?: boolean;
}
```

Federal law is built in as data tables by tax year (ordinary brackets, LTCG
brackets with stacking, standard and 65+ deductions, the 2025–2028 senior
deduction and its phase-out, NIIT, Social Security taxability, IRMAA tiers,
the Uniform Lifetime and Joint Life tables, SS factors). State law is
**caller-supplied** through a small generic profile, because 50 state codes are
not a calculation engine's job and would be the largest source of stale data.
A separate, optional data package with common states can come later.

---

## 5. The engine: one year, step by step

### 5.1 The schedule gains three things

| Field | Built from | Why in the schedule |
|---|---|---|
| `priceIndex` | `economy.inflation` | Prices at the start of year `n` relative to today. `priceIndex_1 = 1`, `priceIndex_{n+1} = priceIndex_n × (1 + i_n)`. Every "today's dollars" amount becomes `amount × priceIndex_n`, and every `Real` output divides by it. Replaces `(1 + i) ** n` everywhere, so varying inflation needs no further change. |
| `alive`, `filingStatus` | household | Fixed by birth years and planning ages |
| `returns`, `tax params`, `rmdDivisor`, `ssFactors`, `medicareBase`, debt payments, ladder rungs | their topics | Fixed by the input and the tables |

The existing rule stands: the RMD **amount**, taxes, IRMAA (it needs MAGI),
VPW spending and guardrails stay in `simulate`.

### 5.2 The ledger

`SimState` keeps balances; each year also keeps a list of entries:

```ts
type Node = { account: string } | "household" | "world" | "irs" | "state" | "market";

interface Entry {
  from: Node; to: Node; amount: number;   // amount >= 0
  kind: EntryKind;                         // "contribution" | "income" | "rung" | "rmd" | "withdrawal"
                                           // | "conversion" | "tax" | "premium" | "spending" | "surplus" | "growth" | …
  rule: RuleId;                            // e.g. "rmd.uniform-table", "withdraw.order"
  detail?: Record<string, number | string>; // the inputs of the rule: { age: 75, divisor: 24.6, priorBalance: … }
}

// core/ledger.ts — the only way money moves
move(state, ledger, from, to, amount, kind, rule, detail?): number  // returns the amount moved, capped by `from`'s balance if an account
```

- **Money is conserved by construction.** `move` debits one node and credits
  another by the same amount. There is no `deposit` that creates money out of
  nothing; contributions come from `world`, growth from `market` (which can
  be negative), taxes go to `irs`.
- **The two equations become a trial balance.** For each node,
  `start + Σ in − Σ out = end`. The household node's trial balance *is* the
  cash equation; each account's is its portfolio equation; their sum is the
  total. Per-account checks come for free, which catches a misrouted
  conversion that a total-only check misses.
- **Row fields are derived.** `withdrawal`, `taxes`, `rmd` and so on are sums
  over entries by kind, so the row and the ledger can't disagree.
- **Explanations are derived** (§9.4): an entry's `rule` and `detail` are
  enough to say in words why it happened.
- **Cost:** about 20–60 entries per year. For Monte Carlo, `detail: "summary"`
  drops the entry list after the row is built.

The cash equation, stated with every term this design adds:

```
income + rungs + rmds + withdrawals + shortfall
  = spending + taxes + premiums + reinvested
```

(`spending` includes debt payments and caller-entered healthcare;
`premiums` are the engine-computed Medicare and IRMAA amounts; conversions
move money between accounts and never touch the household.)

### 5.3 Step order

| # | Step | Topic | Note |
|---|---|---|---|
| 0 | `applyDeaths` | household | At the start of the year after a death: accounts pass to the survivor (§8) |
| 1 | `depositContributions`, inflow `events` | flows | Into each named account, from `world` |
| 2 | `receiveIncome` | income | Social Security, pensions, wages, other → `household` |
| 3 | `payRungs` | accounts | Each ladder pays its rung → `household` |
| 4 | `takeRmds` | tax | Per owner: `prior year-end traditional total ÷ divisor`, less rungs and distributions already taken from those accounts |
| 5 | `setSpending` | spending | The year's target. `fixed`: the schedule's expenses. VPW and guardrails read start-of-year balances (§7) |
| 6 | `convertToRoth` | tax | Policy; nested in the solve when it targets a bracket (§5.5) |
| 7 | `solveWithdrawals` | accounts + tax | Withdraw by the policy, grossed up for federal and state tax, IRMAA and Medicare already known; returns withdrawals, taxes, shortfall |
| 8 | `payOutflows` | spending, tax, healthcare | `household` → `world` (spending), `irs`, `state` |
| 9 | `reinvest` | flows | Surplus → the surplus account, adding to its basis |
| 10 | `grow` | accounts | Each account by its allocation's return; ladders by their recurrence |
| 11 | `recordMagi` | tax | Keep this year's MAGI for IRMAA in year + 2 |

All money still moves at the start of the year, before growth.

### 5.4 RMDs

- Start age by birth year (72 for 1949–1950, 73 for 1951–1959, 75 for 1960
  on); divisor from the Uniform Lifetime Table, or the Joint Life table when
  the spouse is the sole beneficiary and more than 10 years younger.
- Aggregated per owner across traditional accounts, as the draft decided.
- After a spousal rollover, the survivor's own age and table apply.
- The first RMD may legally be delayed to April 1 of the next year (two in
  one year). The engine takes it in the year it's due (simpler and usually
  better for tax); disclosed.

### 5.5 The tax solve, proved

The draft's fixed-point loop works but has no bound on the number of passes.
Bisection does, and the proof is short.

**Setup.** For a year, everything except the withdrawal total `W` is known:
income, rungs, RMDs, conversions, the spending target, and premiums (IRMAA
depends on MAGI from two years ago, so it is *already fixed*: the cliff the
draft worried about is not in the year's equation at all). The withdrawal
policy turns `W` into a draw from each account, in order or in proportion.
Let `T(W)` be the year's total tax (federal + state) with that draw. Define the
net cash from withdrawing `W`:

```
g(W) = W − (T(W) − T(0))
```

We need the smallest `W` with `g(W) ≥ need`, where
`need = spending + premiums + T(0) − income − rungs − rmds`.

**Claim.** If the marginal tax on a withdrawn dollar is below 1, then `g` is
continuous and strictly increasing, so the root is unique and bisection on
`[0, available]` finds it.

**Why the marginal rate is below 1.** A withdrawn dollar adds taxable income
`s ∈ [0, 1]` (1 for traditional, the gain share for taxable, 0 for Roth). The
tax on taxable income is piecewise linear with slopes at most 37% federal +
3.8% NIIT + the state's top rate. The Social Security torpedo multiplies the
slope by at most 1.85, and only at incomes where the federal rate is 12–22%
(`1.85 × 22% ≈ 41%`). The senior-deduction phase-out adds 6% × the bracket
rate. The worst realistic sum stays near 60%, well below 1. Taxable-account
yield tax falls as `W` rises (less left to earn it), which only makes `g`
steeper.

**Bound.** To the half-cent on a $10M range: `⌈log₂(10⁷ / 0.005)⌉ = 31`
passes, always, deterministically.

**When `need` can't be met:** if `g(available) < need`, the engine withdraws
everything available and `shortfall = need − g(available)`. Shortfall stays
"spending not funded", never unpaid tax: tax on what was withdrawn is always
paid first.

**Guard.** The engine checks `g` is increasing at the root (a finite
difference); if a future rule ever breaks the claim, it throws an internal
`Error` naming the year, not a silent wrong answer.

**Conversions that fill a bracket** nest one solve inside another: the
conversion `C` is the largest amount for which taxable income stays at or
below the bracket top *after* the withdrawals needed to pay for it. Taxable
income is increasing in `C`, so the outer search is also a bisection: at most
31 × 31 ≈ 1,000 tax evaluations a year, well under a millisecond.

**A second, independent algorithm for the tests.** Because every federal rule
here is piecewise linear in `W` (compositions of piecewise linear functions
are piecewise linear), `W` can also be found exactly by walking the
breakpoints. The test suite implements that walk as an oracle and checks
bisection against it on generated cases (§10).

### 5.6 Taxable accounts

- **Average-cost basis** (the draft's leaning). A withdrawal of `w` from
  balance `B` with basis `K` realizes `w × (B − K)/B` of long-term gain and
  reduces the basis by `w × K/B`. Contributions and reinvested surplus add
  to the basis dollar for dollar.
- **Yield is taxed every year.** `yield.ordinary × B` (interest, non-qualified
  dividends) and `yield.qualified × B` (qualified dividends) are taxable in
  the year earned, on the balance after withdrawals, and reinvested (adding
  to basis). This is the missing piece in the draft: without it, a bond fund
  in a taxable account grows as if it were in a Roth.
- **LTCG stacking.** Gains and qualified dividends sit on top of ordinary
  income and fill the 0%, 15% and 20% brackets from there.
- Default `costBasis` = balance (no embedded gain), which *understates* tax
  for an old account with gains. Disclosed, with the app encouraged to ask.

---

## 6. Returns: one rate or many?

The checkpoint asks whether to use a single conservative rate across the
portfolio, as MaxiFi does, instead of a rate per account.

### 6.1 Two different rates are being conflated

1. **The growth assumption:** what each asset is assumed to earn in a
   deterministic projection.
2. **The planning rate:** the rate used to turn future amounts into today's
   value (the PV of future Social Security, the cost of a spending floor) and
   to set spending under a VPW-style rule.

MaxiFi uses one safe real rate for both in its base plan, on the economics
argument (consumption smoothing, from Kotlikoff) that a household shouldn't
spend a risk premium it might not earn. Risk is then shown separately with
upside and downside scenarios.

### 6.2 Why per-account rates are a trap

A return belongs to *what* is held, not to the tax wrapper. Giving each
account its own rate embeds an asset-location bet in a projection that shows
no risk. Example, 30 years, 22% tax on traditional withdrawals:

| | Traditional ($500k) | Roth ($500k) | After-tax total |
|---|---|---|---|
| Both at 6% | $500k × 1.06³⁰ × 0.78 | $500k × 1.06³⁰ | **$5,111,707** |
| Bonds in traditional (4%), stocks in Roth (8%) | $500k × 1.04³⁰ × 0.78 | $500k × 1.08³⁰ | **$6,296,253** |

Same average return, 23% more money. Part of that is real (asset location is
a legitimate strategy), but the projection presents it as certain while the
household is in fact holding much more after-tax equity risk. A user who
types a higher rate into the Roth "because it's invested more aggressively"
gets a rosier plan for free.

Worse, with per-account rates the projection can't tell the user whether a
withdrawal order is good because of tax or because of the rates. With a
uniform rate, accounts differ **only** by tax, which is the comparison people
mean to make. That gives a clean, provable identity: with a uniform rate `r`
and a flat tax `t`, traditional and Roth are equal after tax,
`B(1+r)ⁿ(1−t) = B(1−t)(1+r)ⁿ` (computed: $250,156.57 both, for $100k, 6%,
20 years, 22%). Reckon should test exactly that (§10.2).

### 6.3 Why one rate for everything is also wrong

A TIPS ladder's return is contractual. Forcing the market rate onto it makes
it pay out the wrong amounts and stop matching its rungs from year 2 (the
stage 6 draft's decision 4 proved this). The same is true of cash, CDs, fixed
annuities and the debt rate.

### 6.4 Recommendation

- **Default: `returns: { kind: "uniform", real }`** for every `Market`
  holding, with a conservative default real rate the app shows and lets the
  user change. Contractual holdings (ladders, cash, annuities, debts) use
  their own rates.
- **Opt-in: `kind: "classes"`**, with each account's `allocation` blending
  class returns. This is for scenario and Monte Carlo work (stage 9), where
  allocation actually changes risk, and it never applies a rate to an account
  directly.
- **`planningRate` defaults to the safe real yield** (the TIPS yield the
  caller supplies). It's used for present values (§9.2) and for the secure
  side of the spending policy (§7).
- **Rates are real.** A user can understand "3% above inflation" far better
  than "5.6% nominal", and real rates stay consistent when inflation varies.

The draft's leaning ("per account") is superseded: its reason was the ladder,
which §4.3 handles exactly without any account rate.

---

## 7. Spending policy: VPW and the discretionary floor

### 7.1 What VPW is

Variable Percentage Withdrawal (the Bogleheads method) withdraws, each year,
the balance divided by the cost of an annuity-due for the remaining years at
an assumed real return. Its generalization, amortization-based withdrawal
(ABW), allows any rate and adds future income and expenses. The academic
version is Waring and Siegel's "annually recalculated virtual annuity" (ARVA),
which uses the current TIPS yield. They are all one formula:

```
ä(r, N) = (1 − (1 + r)^−N) / (r / (1 + r))     # annuity-due factor; ä(0, N) = N
w_k     = B_k / ä(r, N − k)                     # withdrawal in year k (0-based) of N
```

### 7.2 Proof: what VPW guarantees and what it doesn't

**Lemma.** `ä(r, N) = 1 + ä(r, N−1)/(1 + r)`, by splitting off the first
payment.

**Claim 1 (constant spending when returns match).** If the portfolio earns
exactly `r` every year, `w_k` is the same every year. *Proof:* `B_{k+1} =
(B_k − w_k)(1 + r) = B_k (1 − 1/ä_N)(1 + r)`, where `ä_N = ä(r, N−k)`. By the
lemma `(ä_N − 1)(1 + r) = ä_{N−1}`, so `B_{k+1} / ä_{N−1} = B_k / ä_N`, i.e.
`w_{k+1} = w_k`. ∎

**Claim 2 (never runs out early, always runs out at the end).** `ä ≥ 1`, so
`w_k ≤ B_k` every year, whatever the returns; and in the last year `ä(r, 1)
= 1`, so the whole balance is spent. ∎

So VPW has **zero probability of ruin by construction**. Its risk is
entirely in how much spending moves. That is the trade the research favours
(Scott, Sharpe and Watson's "The 4% rule: at what price?" showed that
spending a fixed real amount from a risky portfolio wastes money in good
markets and fails in bad ones), but it's also why **VPW alone cannot give a
floor**: a floor on a VPW draw is a promise the risky portfolio may not keep.
Imposing `max(floor, w_k)` breaks Claim 2.

### 7.3 Floor and upside

The answer to "can we use VPW for a discretionary floor?" is to split
spending in two and fund each half with the right asset:

1. **The floor** = essential expenses (plus any minimum discretionary amount
   the household names). Fund it with guaranteed income first (Social
   Security, pensions, annuities). The gap left in each year is a liability
   with known amounts: cover it with a ladder, or at least value it at the
   safe rate.
2. **The upside** = discretionary spending, set by ABW on whatever is left
   above the floor's cost.

```
gap_n          = max(0, floor_n − guaranteedIncome_n)            # real, from the schedule
floorCost_k    = Σ_{n ≥ k} gap_n / (1 + planningRate)^(n − k)     # PV at the safe rate
                 (0 when a ladder already covers the gap: its value is already in the balance)
riskAssets_k   = investableBalance_k − floorCost_k
discretionary_k = max(0, riskAssets_k) / ä(r_upside, N − k)
```

- If `riskAssets_k ≥ 0`, the floor is fully funded at the safe rate and the
  plan is **floor-secure**. If it's negative, the floor is underfunded by
  that amount, which is the single most useful number a retiree can be shown.
  The engine reports it as `fundedRatio = investable / floorCost` (with
  guaranteed income counted on both sides, the classic liability-driven
  measure).
- Run ABW with `r_upside = planningRate` and the discretionary amount is
  **secure**: buying a TIPS ladder today would lock it in. Run it with the
  expected rate and it's the **expected** amount, which will move with
  markets. The difference is the risk premium being spent, and showing both
  is something no mainstream consumer tool does.

### 7.4 Worked example

A couple, both 65, planning 30 years. Essential spending $60,000 real;
Social Security $45,000 real already claimed; portfolio $1,000,000; TIPS real
yield 2%; expected real return on the risk assets 4%.

| | Amount | How |
|---|---|---|
| Floor gap | $15,000 a year | 60,000 − 45,000 |
| Floor cost | $342,665.77 | 15,000 × ä(2%, 30) = 15,000 × 22.84438 |
| Risk assets | $657,334.23 | 1,000,000 − 342,665.77 |
| Secure discretionary | $28,774.43 | 657,334.23 ÷ ä(2%, 30) |
| Expected discretionary | $36,551.64 | 657,334.23 ÷ ä(4%, 30) = × 0.0556059 |
| Year-1 spending (expected) | $96,551.64 | 60,000 + 36,551.64 |

Checks (computed, Appendix A):

- With 4% every year, discretionary is $36,551.64 in year 1 and year 30, and
  the risk assets end at `8 × 10⁻¹¹`, confirming Claims 1 and 2.
- With a −20% first year and 4% after, discretionary falls once to $28,116.64
  and then stays there. **Essential spending doesn't move**, total spending
  falls 8.7% (not 23%), and the plan never runs out. Compare spending a fixed
  $96,552 a year (withdrawing $51,552 from the whole portfolio): in the same
  sequence it runs out in year 23.

### 7.5 Guardrails

Guardrails stay on the roadmap as a second policy because many people and
advisors use them. The design recommends **amount-based guardrails on the
discretionary part only** (cut discretionary by X% when the withdrawal rate
rises above an upper rail, raise it when it falls below a lower rail), and
never touching the floor. Two notes from recent practice:

- The Guyton–Klinger rules can demand large cuts at exactly the wrong time;
  advisors (Kitces, Income Lab) have moved to "risk-based" guardrails set on
  a modelled probability of success. Those need many simulations inside each
  year, which belongs in a caller-side tool built on Reckon's scenario
  runner, not in the engine.
- With floor-and-upside, guardrails and ABW become close cousins: ABW is a
  guardrail with infinitely many small rails. Offer both; recommend ABW.

### 7.6 Horizon

ABW needs a horizon. The default is the later planning age; a high one (95
or 100) is the conservative choice. The docs should explain that the best
longevity insurance is usually delaying Social Security, then an annuity,
not a longer ABW horizon.

---

## 8. Married households and the survivor years

What changes after the first death, all derived from `alive` on the
schedule:

| Area | Rule |
|---|---|
| Filing status | Married filing jointly through the year of death; single from the next year (qualifying surviving spouse needs a dependent child: out of scope) |
| Tax brackets, standard deduction, IRMAA tiers, NIIT, SS taxability | Single thresholds, roughly half the joint ones, on income that often falls much less than half. This is the "widow's penalty"; the output makes it visible |
| Social Security | The survivor keeps the larger of own and the deceased's benefit |
| Pensions | Continue at `survivorFraction`, or stop |
| Accounts | The deceased's traditional and Roth accounts pass to the survivor as a spousal rollover (survivor's age for RMDs from the next year). Joint taxable accounts keep their balance; the deceased's half gets a stepped-up basis (step-up on the full balance in community-property states: a flag on the state profile) |
| Spending | Each `Expense` multiplies by `survivor` (default 1). The docs suggest a range of 0.6–0.8 for essential spending rather than one number |
| Debts | Unchanged unless the caller ends them |

Single households use exactly the same code: there's never a second
person to survive.

The **survivor scenario** is the year of first death. The engine uses each
person's `planningAge`; a caller can loop over earlier first deaths to show
the range (two lines of code with the scenario runner).

---

## 9. Output: rows, the balance sheet, metrics and explanations

### 9.1 Rows, grouped

```ts
interface ProjectionYear {
  year: number; calendarYear: number;
  ages: Record<string, number>; alive: Record<string, boolean>; filingStatus: "single" | "mfj";
  priceIndex: number;

  balances: {                       // per account and total, start and end, nominal and Real
    accounts: Record<string, { start: number; end: number; endReal: number; basis?: number }>;
    total: { start: number; end: number; endReal: number };
    afterTax: { end: number; endReal: number };      // §9.2
    debts: Record<string, number>;
  };
  cash: {                           // the household's year, nominal (each has a Real twin)
    income: Record<string, number>; rungs: number; rmds: number; withdrawals: Record<string, number>;
    conversions: number; spending: { essential: number; discretionary: number };
    taxes: { federal: number; state: number }; premiums: { medicare: number; irmaa: number };
    surplus: number; shortfall: number;
  };
  tax: {
    agi: number; magi: number; taxableIncome: number; ordinary: number; gains: number;
    ssTaxable: number; marginalRate: number;          // tax on the next $100 of traditional withdrawal, ÷ 100
    bracket: { rate: number; headroom: number };      // room left in the current ordinary bracket
    irmaa: { tier: number; headroomForYear: number }; // MAGI room before this year's income moves year+2 up a tier
  };
  policy: { fundedRatio?: number; secureDiscretionary?: number; expectedDiscretionary?: number };
  ledger?: Entry[];                 // with detail: "full"
}
```

`marginalRate` and `bracket.headroom` are what the Owl review said a caller
needs to search conversion policies; IRMAA headroom is what advisors check
every December.

### 9.2 The economic balance sheet

Advisors look at a household's balance sheet, not just its accounts. Each
row can report, at the planning rate:

- **After-tax value of accounts:** traditional × (1 − an assumed rate, by
  default the year's marginal rate), taxable less tax on embedded gains, Roth
  as is. This is what makes a $1M IRA and a $1M Roth comparable.
- **PV of guaranteed income** (Social Security, pensions, annuities, ladder
  rungs): the "bond" most retirees don't know they own.
- **PV of the floor** (essential spending + debt payments) as the liability.
- **Funded ratio** = (after-tax investable + PV guaranteed income) ÷ PV floor.
  Above 1 means the essentials are covered whatever markets do.

### 9.3 Summary

Sums across decades are reported in **real** dollars (a nominal sum adds
2026 dollars to 2056 dollars). The nominal totals remain for reconciliation.

```ts
interface ProjectionSummary {
  endBalanceReal: number; endAfterTaxReal: number;       // the legacy, in today's dollars
  lifetimeTaxReal: number; lifetimeTaxPv: number;        // PV at the planning rate
  lifetimeSpendingReal: { essential: number; discretionary: number };
  minDiscretionaryReal: number;                          // the worst year's discretionary spending
  totalShortfallReal: number; firstShortfallYear: number | null;
  fundedRatioYear1: number;
  survivor: { firstDeathYear: number | null; taxRateBefore: number; taxRateAfter: number };
  // plus today's nominal totals
}
```

### 9.4 `explain`

```ts
explain(result: ProjectionResult, q: { year: number; field: string }): Explanation
// Explanation = { value: number; text: string; parts: { amount; rule: RuleId; text; source }[] }
```

Built entirely from the ledger and the rule registry (§11.1). For example,
the 2031 withdrawal from Pat's IRA:

> **$12,412 from pat-ira in 2031.** $8,130 was Pat's required minimum
> distribution: at 75, the IRS divisor is 24.6, and Pat's IRAs were worth
> $200,000 at the end of 2030 (IRS Pub. 590-B, Table III). The other $4,282
> covered spending that income and the RMD didn't, following the withdrawal
> order (taxable first; the brokerage account was empty).

The text comes from templates in the registry filled with `detail`, so it's
deterministic and testable, and no language model is involved.

### 9.5 Disclosures

Validation stays as it is: inputs that make the math meaningless throw. But
some *defaults* matter enough that the user should see them. `result.disclosures`
lists each assumption the engine applied that the input didn't state:

```ts
{ id: "tax.extrapolated", text: "Federal tax brackets after 2026 are estimated by indexing 2026's to your inflation rate.", fromYear: 2027 }
{ id: "basis.default", text: "brokerage has no cost basis entered, so it's assumed to have no gains.", account: "brokerage" }
{ id: "ladder.cost-mismatch", text: "tips-ira cost 1.2% more than its rungs are worth at 2.00%. Check the yield." }
```

This doesn't contradict "no warnings": it judges nothing about the user's
inputs, it states what the engine assumed. It's decision D12.

---

## 10. Verification: how we know it's right

Five layers. Each catches a different kind of mistake; together they are the
"prove it" the checkpoint asks for. All run under `bun test` with no
dependencies.

### 10.1 Invariants on every projection (extend what exists)

Run on every projection any test produces, via `tests/helpers/`:

- **Trial balance per node:** every account, the household, and the total
  (§5.2).
- **No negative balances**, ever.
- **Taxes are consistent:** the recorded tax equals `taxOn` of the year's
  final income and withdrawals, within half a cent.
- **Real/nominal consistency:** every `xReal = x / priceIndex` (start-of-year
  amounts) or `/ priceIndex_{n+1}` (end-of-year balances).
- **Rows match the ledger:** each row field equals the sum of its entries.

### 10.2 Closed-form identities

Each is a proof from §4–§7, made executable:

| Identity | Test |
|---|---|
| Ladder recurrence | Ladder account ends at 0 after the last rung; its real balance falls by exactly the rungs |
| ABW Claims 1 and 2 | Constant discretionary when returns equal `r`; balance never negative; zero after year N |
| Traditional = Roth under a flat tax and uniform return | Same after-tax end value to the cent |
| Annuity factor | `ä(r, N) = 1 + ä(r, N−1)/(1+r)`; `ä(0, N) = N` |
| Mortgage | Balance reaches 0 at the term; payments sum to principal + interest |
| Average-cost basis | Withdrawing everything realizes exactly `balance − basis` of gain |
| Social Security factors | 62 → 70% of PIA for FRA 67; 70 → 124% |

### 10.3 Metamorphic tests

Change the input in a way whose effect is known, and check the effect:

- **Scaling.** Multiply every dollar amount *and* every tax threshold by `k`:
  every output dollar scales by `k` and every rate is unchanged. (Tax is
  homogeneous when the thresholds scale with it.)
- **Real-terms invariance.** Run with inflation `i` (all thresholds indexed)
  and with inflation 0: every `Real` output is identical. Then make one
  unindexed threshold (NIIT) binding: the `i > 0` run must pay *more* tax.
  This catches the classic mistake of indexing a fixed threshold, which the
  draft flagged.
- **Order independence.** Shuffle the `accounts`, `income` and `expenses`
  arrays, and swap the two people: the same results, keyed by id.
- **Monotonicity.** More spending never leaves a larger end balance; a
  higher return never a smaller one; a later Social Security claim never a
  smaller benefit.
- **Single as couple.** A couple where one person has no income or accounts
  and dies in year 1 matches the single-person plan from year 2, except the
  filing status in year 1.

### 10.4 Property tests with a seeded generator

A ~30-line seeded PRNG (xoshiro128 or mulberry32) in `tests/helpers/`
generates thousands of valid random plans; each is projected and checked
against 10.1 and the relevant parts of 10.3. Failures print the seed, so they
reproduce exactly. No property-testing library is needed. The library itself
stays free of randomness.

### 10.5 Golden cases and an oracle

- **Golden cases from the sources:** the IRS RMD examples in Pub. 590-B, the
  Social Security benefit worksheet in Pub. 915, the tax computation for a
  few hand-checked returns, SSA's claiming-factor examples. Each test cites
  the page.
- **A differential oracle:** a deliberately slow, separate implementation in
  `tests/oracle/` of the tax function (the breakpoint walk of §5.5) and of a
  plain year loop for simple plans, written from the docs and not from the
  engine's code. Agreement between two independent implementations is the
  strongest practical evidence of correctness.
- **Worked examples in the docs are fixtures.** Each doc table is generated
  from a JSON input in `tests/fixtures/` by a script, and a test fails if the
  doc and the engine disagree. Docs can't drift.
- **Annual table update** has a checklist and a test that each table year has
  every parameter, with its source.

Coverage target: every rule id in the registry is exercised by at least one
golden case and one invariant test (checked by a test that scans the ledger
entries the suite produces).

---

## 11. Explainers and user documentation

Two audiences, both served from data in the repo so nothing is written twice.

### 11.1 The rule registry (both audiences)

```ts
// src/content/rules.ts
export const RULES = {
  "rmd.uniform-table": {
    title: "Required minimum distribution",
    summary: "From {startAge}, the IRS requires a yearly withdrawal from traditional IRAs: last year's year-end balance divided by a factor for your age.",
    formula: "rmd = priorYearEndBalance / divisor(age)",
    explain: "{person} had to take {amount} at {age}: {priorBalance} ÷ {divisor}.",
    source: { title: "IRS Publication 590-B", section: "Appendix B, Table III", year: 2026 },
    code: "src/topics/tax/rmd.ts",
    tests: ["tests/topics/tax/rmd.test.ts"],
    glossary: ["rmd", "traditional-ira"],
  },
  // …
} as const satisfies Record<RuleId, Rule>;
```

Used by `explain`, by the docs generator, and by a test that fails when a
ledger entry names a rule with no registry entry or no doc page.

### 11.2 Code explainers (contributors)

To keep comprehension debt low as the code grows:

- **One explainer per topic** in `design/explain/<topic>.md`: what the topic
  owns, its rules (linking registry ids), its step(s) and where they sit in
  the order, a worked example (a fixture), and the "gotchas" (e.g. "NIIT
  thresholds are never indexed").
- **Header comments on every rule function** in a fixed shape: the rule in
  one sentence, `@source`, `@rule <id>`, and an `@example` that is the
  golden test's input.
- **A "follow a dollar" walkthrough** in `design/explain/one-year.md`: one
  year of the §7.4 example, every step, every entry, every equation. A new
  contributor reads this first.
- **`decisions.md` keeps doing its job**; this report, once approved, is
  condensed into it.
- **A map of where each rule lives** generated from the registry
  (`design/explain/rules.md`), so "where is IRMAA computed?" has one answer.

### 11.3 User documentation (for the consuming app)

Written for people who aren't financial experts, shipped in the package:

- **`GLOSSARY`** (exported data): term, one-sentence definition, a longer
  plain explanation, an example with numbers, why it matters to the user,
  related terms. "Real dollars", "RMD", "IRMAA", "cost basis", "funded
  ratio", "floor", "sequence risk", "provisional income" and so on.
- **`FIELDS`** (exported data): for every input and output path, a label, a
  plain description, the unit (`dollars-today`, `dollars-nominal`, `rate`,
  `age`, `year`), whether it's an input default, and glossary links. The app
  builds forms, tooltips and table headers from it. A test checks every
  field in the TypeScript types has an entry.
- **`docs/guide/`** (Markdown, in the package): short concept pages for the
  app to link or embed. "Why your numbers are in today's dollars", "What
  happens to taxes when a spouse dies", "Floor and upside, in plain words",
  "Why we use one return for everything".
- **`explain()`** for the per-number "why?" button.

The style follows the current docs: short sentences, tables, one idea per
paragraph, every number checkable.

---

## 12. Where Reckon can beat the popular tools

What an advisor would want from an engine, and what consumer tools mostly
don't give:

| Need | Common practice in consumer tools | Reckon |
|---|---|---|
| Trust the numbers | Opaque outputs; probability of success as one number | Every dollar traced to a rule and a source; invariants checked on every run |
| Bond/TIPS ladders | Approximated as pensions or annuities; RMD errors | First-class, exact by construction (§4.3) |
| Couples | Survivor years crude or missing | Full survivor transition; the widow's penalty made visible (§8) |
| IRMAA | Ignored or applied to the same year | Two-year lag, tier headroom reported (§5.5, §9.1) |
| Unindexed thresholds | Often indexed by mistake | Tagged per parameter, tested (§10.3) |
| Spending | Fixed real amount, then "probability of success" | Floor and upside; secure vs expected discretionary; funded ratio (§7) |
| Tax drag in taxable accounts | Often ignored | Yield taxed every year (§5.6) |
| Roth conversions | Black box, or manual | Transparent bracket- and IRMAA-aware policies; marginal rate and headroom per year |
| Comparisons | Hard to see why plan A beats plan B | Diff two results by ledger kind: "plan B pays $41k less lifetime tax (real), mostly from conversions in 2027–2031" |
| Mortgage | Indexed with spending | Level nominal payment, real cost falls |
| Social Security risk | Not modelled | Optional benefit-cut stress test |

**Ideas from recent research to build in, in order of value:**

1. **ARVA / ABW spending** (Waring & Siegel 2015; Bogleheads VPW and ABW;
   TPAW planner): §7.
2. **Floor and upside / liability matching** (Pfau's safety-first style;
   Sharpe's lockbox work; Scott, Sharpe & Watson 2009): §7.3.
3. **Conservative return assumptions.** Recent studies using broader
   international data (Anarkulova, Cederburg and O'Doherty) find safe
   withdrawal rates well below 4%, while Bengen's 2025 update with more asset
   classes argues higher. The spread itself argues for a conservative default
   and for showing the assumption, not hiding it (§6).
4. **The retirement spending "smile"** (Blanchett 2014): real spending tends
   to fall through mid-retirement and rise late. Offered as an optional
   `shape`, not a default.
5. **Risk-based guardrails** (Kitces / Income Lab): supported by the scenario
   runner, outside the engine (§7.5).
6. **Probability of adjustment, not probability of success**, in the
   scenario summary (stage 9): how often, and by how much, discretionary
   spending would have to fall.

**A plan diff** (`diffResults(a, b)`) is a small, novel feature worth adding
with the ledger: it groups the differences by entry kind and year and says
in words where the money went.

---

## 13. Known simplifications

Stated plainly, each with its direction of error, and each listed in the
user docs:

| Simplification | Effect |
|---|---|
| Annual steps, all money at the start of the year | Withdrawals conservative (miss half a year of growth); contributions slightly optimistic (about `r/2` of one year's contributions) |
| Deterministic planning ages | Longevity is a scenario, not a distribution, until stage 9 |
| Average-cost basis, all gains long-term | No lots, FIFO or loss harvesting |
| Ladder valued at its yield | Ignores rate changes before maturity (irrelevant if held to maturity) |
| State tax from a caller profile | Only as good as the profile; no local taxes |
| No ACA premium credits | Pre-65 retirees with low income are shown higher costs than they'd pay |
| No Social Security earnings test, no WEP/GPO (repealed in 2025 anyway), no child benefits | |
| No inherited IRAs, Roth five-year rule, 72(t), still-working RMD exception, QCDs | QCDs are a good follow-up once `birthMonth` exists (70½) |
| Taxes paid in the year | Ignores the April timing |
| Tax law after the last table year extrapolated | Disclosed; law changes are scenarios |

---

## 14. Revised roadmap

The order puts the cheap-now-expensive-later foundations first, and splits
the stage 6 draft so each stage can be reviewed on its own.

| # | Stage | Contents | Breaking |
|---|---|---|---|
| 4 | **Foundations** | Price index on the schedule; real returns; the ledger and `move`; row grouping; `alive` and `planningAge`; `birthMonth?`; the rule registry skeleton; `FIELDS`; disclosures; seeded property-test helper | Yes: row shape; `assumptions.returnRate` becomes real |
| 5 | **Accounts** | Account types and ownership; market, cash and ladder holdings; contributions by account; withdrawal policies; RMDs; per-account trial balance. Taxes still 0 | Yes: `portfolio` → `accounts`; `household` required |
| 6 | **Federal tax** | Ordinary and LTCG brackets, deductions, SS taxability, NIIT; the bisection solve with its oracle; basis and yield tax; filing status; tax outputs; table data and the annual update checklist | No |
| 7 | **Income types** | Social Security (claiming, spousal, survivor, cut); pensions and presets (military, federal); annuities; wages; the survivor transition | Income flows change shape |
| 8 | **Expenses, debt, healthcare, state** | Expense list with categories and survivor factors; debts; one-off events; Medicare and IRMAA with lag; state tax profile | `spending.annual` shim removed |
| 9 | **Spending policies and conversions** | Floor and upside with secure/expected discretionary; guardrails; Roth conversion policies; economic balance sheet and funded ratio; `explain`; `diffResults` | No |
| 10 | **Scenarios** | Return and inflation sequences; asset classes; a scenario runner with a seeded generator and caller-supplied history; outcome distributions (spending percentiles, probability and size of adjustment) | No |
| 11 | **Policy search** (optional module) | Grid and bisection over policy parameters, as the Owl review proposed | No |
| — | **Docs track** | User guide pages and `GLOSSARY` entries written with each stage; explainers per topic | — |

Each stage still gets its own draft in `design/drafts/` following the
architecture checklist. This report is the map they're drafted from.

---

## 15. Decisions to approve

Each with the recommendation. Approving this report approves the
recommendations unless noted otherwise.

| # | Decision | Recommendation | Alternatives |
|---|---|---|---|
| D1 | Positioning | A verifiable simulator with policies; no optimizer | An LP optimizer (rejected in learn-owl.md) |
| D2 | Money movement | The ledger, with `move` as the only primitive | Keep `deposit`/`withdrawUpTo` and add per-account equations by hand |
| D3 | Inflation | A per-year price index on the schedule, from stage 4 | Wait for stage 10 |
| D4 | Returns | Real rates; one uniform rate for market assets by default; asset classes opt-in; contractual rates for ladders, cash, annuities | Per-account rates (draft leaning) |
| D5 | Planning rate | Separate `planningRate`, default the safe real yield | Use the growth rate |
| D6 | Ladders | First-class holding with rungs and a derived balance | The draft's account + distribution + order exclusion |
| D7 | Spending | Floor and upside, ABW for the upside; guardrails as a second policy; `fixed` the default | VPW on the whole portfolio; guardrails only |
| D8 | Tax solve | Bisection with the convergence proof and a guard; breakpoint walk as test oracle | Fixed-point iteration (draft) |
| D9 | RMD above a ladder's rung | From market traditional accounts first, then pro-rata rung sale | Error; or take it all from market accounts and let them go negative (no) |
| D10 | State tax | Caller-supplied profile; no built-in state tables in core | Built-in tables for all states |
| D11 | `household` | Required from stage 5 | Optional with defaults |
| D12 | Disclosures | `result.disclosures` lists applied defaults and extrapolations | None (current) |
| D13 | Summary totals | Real totals first, nominal kept | Nominal only (current) |
| D14 | Content as data | `RULES`, `GLOSSARY`, `FIELDS` exported; tests tie them to code | Docs written separately |
| D15 | Survivor | Full transition at first death, as in §8 | Defer |
| D16 | Roadmap | As in §14 | Keep the current order with stage 6 as one stage |
| D17 | Housekeeping | Track `learn-owl.md` in `design/research/`; condense this report into `decisions.md` once approved | — |

Open questions that don't block approval and belong to their stage drafts:
the default conservative real rate shown to users (stage 4); the survivor
spending default (stage 8); whether `explain` text needs localization
(stage 9); the history data source and its licence (stage 10).

---

## Appendix A: how the numbers were checked

Every figure in this report came from this script, run with `bun`:

```ts
const adue = (r: number, n: number) => (r === 0 ? n : (1 - (1 + r) ** -n) / (r / (1 + r)));

// §4.3 ladder: 15 rungs of 40,000 at 2%
40_000 * adue(0.02, 15);                         // 524,249.95
let b = 40_000 * adue(0.02, 15);
for (let k = 0; k < 15; k++) b = (b - 40_000) * 1.02;   // 4.5e-10

// §6.2 asset location, 30 years, 22% on traditional
500_000 * 1.06 ** 30 * 0.78 + 500_000 * 1.06 ** 30;     // 5,111,707.14
500_000 * 1.04 ** 30 * 0.78 + 500_000 * 1.08 ** 30;     // 6,296,253.47 (×1.232)
100_000 * 1.06 ** 20 * 0.78;                             // 250,156.57 = Roth

// §7.4 floor and upside
const floor = 15_000 * adue(0.02, 30);                   // 342,665.77 (ä = 22.84438)
const risk = 1_000_000 - floor;                          // 657,334.23
risk / adue(0.02, 30);                                   // 28,774.43 secure
risk / adue(0.04, 30);                                   // 36,551.64 expected (1/ä = 0.0556059)
// ABW over 30 years at 4%: every year 36,551.64; end 8.3e-11
// −20% then 4%: 36,551.64, then 28,116.64 every year after; end 6.4e-11
// fixed 51,551.64 a year from 1,000,000, −20% then 4%: balance goes negative in year 23

// §4.5 mortgage: 250,000 at 6.5% over 15 years
250_000 * 0.065 / (1 - 1.065 ** -15);                    // 26,588.20; / 1.025^14 = 18,817.19

// §5.5 bisection bound
Math.ceil(Math.log2(1e7 / 0.005));                       // 31
```

## Appendix B: sources to cite in the rule registry

Tables and thresholds come from primary sources, never from other planners'
code (Owl is GPL-3; its docs are CC-BY-NC-SA). To be verified against the
current editions when each stage is built:

- **IRS:** the yearly Revenue Procedure for inflation adjustments (brackets,
  standard deduction, LTCG thresholds); Pub. 590-B (RMDs, Tables II and III);
  Pub. 915 (Social Security taxability); Form 8960 instructions (NIIT);
  Pub. 17. The 2025 reconciliation act (OBBBA) for the permanent TCJA brackets
  and the 2025–2028 senior deduction.
- **SSA:** full retirement age by birth year; early-claiming reduction and
  delayed retirement credits; spousal and survivor benefit rules (POMS); the
  annual Trustees Report for the depletion stress test.
- **CMS:** Part B and Part D premiums and IRMAA tiers by year.
- **DoD / DFAS:** military retired pay COLA and Survivor Benefit Plan.
- **Research:** Waring & Siegel (2015), "The Only Spending Rule Article You
  Will Ever Need", *Financial Analysts Journal*; Scott, Sharpe & Watson
  (2009), "The 4% Rule — At What Price?", *Journal of Investment Management*;
  Blanchett (2014), "Exploring the Retirement Consumption Puzzle", *Journal
  of Financial Planning*; Anarkulova, Cederburg & O'Doherty, on safe
  withdrawal rates in developed markets; Bengen (2025), *A Richer Retirement*;
  the Bogleheads wiki pages on VPW and ABW; Kotlikoff on consumption
  smoothing (MaxiFi). Each to be re-read before it's cited in user docs.
