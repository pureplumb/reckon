# Learning from Owl

Notes on [Owl](https://github.com/mdlacasse/Owl) ("Optimal Wealth Lab"), an
open-source US retirement planner, read at commit `3220bc1` (version
2026.11.24). The goal is to decide whether an **optimizer** like Owl is more
useful than a **simulator** like Reckon, and what Reckon should take from it.

Sources: `papers/owl.tex` (the formulation, about 7,000 lines),
`info/modeling-capabilities.md`, and the code in `src/owlplanner/`.

> **Licence.** Owl's code is GPL-3 and its docs are CC-BY-NC-SA-4.0.
> Reckon can learn from the ideas but must not copy code or prose. Take tax
> tables and thresholds from the IRS and SSA, not from Owl.

## The difference in one sentence

A simulator answers *"if I follow these rules, what happens?"* An optimizer
answers *"what is the best thing to do, given these rules and goals?"*

Reckon is given the spending and the flows, and walks the years forward.
Owl is given the goals and the constraints, and solves for the withdrawals,
Roth conversions and spending of every year at once.

## How Owl's optimizer works

### 1. The whole plan is one linear program

Owl writes the plan as a linear program (LP): a set of unknowns, linear
equations and inequalities between them, and one linear quantity to
maximize. A solver (HiGHS, which is open source, or MOSEK, which is
commercial) finds the values that maximize it while meeting every
constraint. All years are solved together, so a decision in year 3 can be
made *because of* its effect in year 20.

Years are annual steps from this year to the last person's assumed death.
Death years are fixed inputs.

### 2. The unknowns (decision variables)

Per person `i`, account `j` (taxable, tax-deferred, Roth, HSA) and year `n`.
All are non-negative.

| Variable | Meaning |
|---|---|
| `b[i,j,n]` | Balance at the start of the year |
| `w[i,j,n]` | Withdrawal |
| `x[i,n]` | Roth conversion (tax-deferred → Roth) |
| `d[i,n]` | Surplus deposited into the taxable account |
| `g[n]` | Net spending |
| `s[n]` | Surplus |
| `f[t,n]` | Ordinary income falling in tax bracket `t` |
| `e[n]` | Standard deduction actually used |
| … | Further variables for capital-gains brackets, Medicare, ACA, state tax |

Everything else is a parameter computed in advance: returns, inflation,
wages, Social Security and pension amounts, bracket widths, RMD divisors.
That split is close to Reckon's schedule (known in advance) versus
`simulate` (depends on the balance). The difference is that in Owl the
second group is unknowns the solver chooses, not results of fixed rules.

### 3. The constraints

The main ones, all linear:

- **Account dynamics.** Each year: next balance = (balance − withdrawals −
  conversions + deposits + contributions) × growth. This is the same as
  Reckon's portfolio equation, written once per account per year.
- **Cash-flow balance.** Net spending = income + withdrawals − surplus −
  taxes − premiums − debts. This is Reckon's cash equation, but with
  spending as an unknown.
- **Progressive tax as bracket fills.** Taxable income is split as
  `G[n] = Σ f[t,n]`, with each `0 ≤ f[t,n] ≤ bracket width`. The tax is
  `Σ rate[t] × f[t,n]`. Because rates rise with income and the solver is
  minimizing cost, it fills the cheap brackets first, so a progressive tax
  stays linear. This only works while the objective "cares" about tax; when
  it doesn't, the solver may fill brackets out of order and report wrong tax,
  which Owl detects and fixes with small penalties.
- **RMDs** as a floor: `w[i,taxdeferred,n] ≥ RMD fraction × prior balance`.
- **Roth rules:** the five-year rule as minimum balances; no conversions in
  the last two years.
- **Spending shape:** each year's spending is tied to the first year's by
  the profile (flat or smile), within an optional ± slack.
- **Bequest floor:** the after-tax estate at the end is at least the goal.
  Tax-deferred balances are discounted by the heirs' tax rate.
- **Withdrawal order (optional):** Owl leaves the order free by default.
  "Taxable first, then tax-deferred, then Roth" is forced only as a
  *baseline* to measure what optimizing adds, and it needs binary variables.

### 4. The objective

One of:

- **Maximize spending:** maximize the sum of real spending over all years,
  subject to the bequest floor. This is the default.
- **Maximize bequest:** maximize the after-tax estate, subject to a fixed
  spending level.

An optional time preference discounts later years, so spending isn't pushed
to the end. Tiny tie-break weights pick one solution where many are equally
good (e.g. which spouse withdraws a dollar).

### 5. What isn't linear: the self-consistent loop

Several real rules aren't linear in income:

- Social Security taxability (depends on provisional income, which includes
  the benefits)
- Medicare IRMAA tiers (cliffs, on MAGI from two years earlier)
- NIIT, the capital-gains bracket edges, the senior deduction phase-out, ACA
  premium credits
- the gain share of taxable withdrawals

Owl fixes each of these at its value from the previous solve, solves the LP,
recomputes them from the new plan, and repeats until they stop changing. It
usually takes fewer than fifteen solves. Owl's own docs note the limits:

- The loop can settle on a plan that is **self-consistent but not optimal**.
  Within each solve these quantities are constants, so the solver can't
  trade income against them (e.g. stay just under an IRMAA tier).
- It can cycle. Owl damps the Social Security estimate (30% new, 70% old)
  and keeps the best iterate of a cycle.

For better accuracy, each of these can instead be modelled with binary
(0/1) variables, making a mixed-integer program (MILP). That is exact for
the thresholds it covers, but much slower: on one case HiGHS was 49–238×
slower than MOSEK and proved no optimum. A faster "local search" mode
improves the loop's plan without proving it's the best.

### 6. Some decisions are searched, not solved

Social Security claiming age is **not** a variable in the LP. Owl tried
that and removed it: it priced claiming ages on nearly pre-tax benefits,
and once the tax was modelled exactly the solver couldn't tell neighbouring
months apart. Instead Owl solves the full plan once per candidate claiming
month (62 to 70) and keeps the best, holding one spouse's age while
searching the other's.

So even inside an optimizer, the hard decisions are made by **running the
model many times and comparing**, which is what a simulator does.

### 7. Uncertainty: many solves, each with perfect foresight

- **Historical / Monte Carlo:** Owl generates return-and-inflation
  sequences (historical replay, bootstrap, Gaussian, VAR, GARCH, copulas,
  regime models) and solves the full optimization **once per sequence**.
- Each solve **knows its whole future**. It converts to Roth before a crash
  it can see coming. Owl says so itself: the spread of results "understates
  true decision uncertainty", and only the first year's decisions are ever
  acted on before re-planning.
- **Committed spending:** from the best spending of each scenario, a small
  second LP picks one spending level to commit to, trading spending against
  expected shortfall. The cautious end is the classic "safe withdrawal rate".
- **Longevity:** death ages can be drawn from life tables per scenario.

### 8. Explanations from the solver

Every constraint carries a tag (e.g. `("rmd", i, n)`). After the solve, the
shadow prices of the constraints say what each one costs, e.g. "the $500k
bequest goal costs $X of lifetime spending". Cliffs are reported as the
headroom to the next threshold. This is something only an optimizer can
give.

### 9. Scale

`plan.py` alone is about 8,500 lines, and the project about 100,000 lines of
Python, with a required LP solver and optional commercial one.

## Optimizer or simulator?

### What each answers well

| Question | Optimizer | Simulator |
|---|---|---|
| How much should I convert to Roth each year? | **Directly** | Only by trying many amounts |
| Which account should I draw from? | **Directly** | Follows a given order |
| What's the most I can spend and leave $X? | **Directly** | By search over spending |
| What happens if I follow *this* plan? | Only by pinning every decision | **Directly** |
| What if I cut spending 10% after a bad year? (guardrails, stage 5) | Hard: a rule that reacts to the balance isn't linear, and with perfect foresight there are no surprises to react to | **Directly**: it's a year step |
| How often does a plan fail across 10,000 sequences? | One full solve per sequence, each with foresight | **Cheap**: one pass per sequence |
| Why is the answer what it is? | Shadow prices | The rows: each number follows from a stated rule |
| Will it give the same answer tomorrow? | Same input and solver, yes; a different solver or version may pick another of several equal plans | Yes, always |

### Strengths of the optimizer

- It finds strategies a person wouldn't think to try: filling a low bracket
  with conversions in the years between retirement and Social Security, or
  drawing tax-deferred before taxable.
- It weighs every year at once, so it can trade a little tax now for a lot
  later.
- It can say what each goal or rule costs.
- Owl's "compare to baseline" shows the value of the strategy against a
  simple rule-based plan, which is a useful number to show people.

### Weaknesses of the optimizer

- **Perfect foresight.** With varying returns every scenario is solved
  knowing the future, so it is optimistic, and a reacting policy can't be
  expressed.
- **The answer is a schedule, not a rule.** "Convert $47,312 in 2027" is
  only valid for the assumed returns. In practice it's re-run each year.
- **Linearity forces approximations.** The real tax code is full of kinks
  and cliffs. Each gets either an outer loop (which may not find the
  optimum) or binary variables (which may not finish).
- **Degenerate solutions.** Many plans can be equally good; tie-breaks and
  penalties are needed to get a sensible, stable one.
- **Weight.** It needs a solver. Reckon has no runtime dependencies; an LP
  solver in TypeScript would mean either a dependency (e.g. a WebAssembly
  build of HiGHS) or writing a solver.
- **Harder to check.** Reckon checks every projection against two yearly
  equations. An optimizer's result can satisfy every equation and still be a
  poor plan because of the approximations above.

### Strengths of the simulator

- Transparent: every number in a row follows from a rule in
  `projection.md`.
- It handles rules that react to the balance (guardrails, "stop
  conversions if the balance falls"), which are the rules people actually
  follow.
- Monte Carlo and backtests are cheap and honest: no foresight.
- Small, pure and dependency-free, and easy to run in a browser.

### Weaknesses of the simulator

- It only evaluates a plan; someone has to propose the plan.
- Good tax strategies (conversion amounts, withdrawal mix) have to be found
  by search.

## What this means for Reckon

**Recommendation: keep Reckon a simulator, and make it easy to search.**

1. **Optimizing adds most for tax strategy**: Roth conversions and
   withdrawal order. Those are stage 6 and later. Before stage 6, with one
   account and no tax, there is nothing for an optimizer to choose except
   spending.
2. **Owl itself searches where its optimizer struggles** (claiming ages).
   Most of the value can be had by running a simulator over a small set of
   **policy parameters**, rather than over every dollar of every year:
   - withdrawal order (a list, or proportional)
   - Roth conversions as a rule: "convert up to the top of the 12% bracket
     until age 73", parameterized by bracket and end age
   - Social Security claiming age per person
   - spending level (bisection for "the most I can spend and leave $X")

   A search over a few such parameters is a few thousand projections. That
   is cheap for Reckon, needs no solver, and every candidate is checked by
   the two equations.
3. **Rules beat schedules under uncertainty.** A policy like "fill the 12%
   bracket" can be tested across 10,000 return sequences without foresight;
   an optimized schedule can't.
4. **What the engine should allow, so search stays outside it:**
   - Stage 6: express withdrawal order and Roth conversions as input
     (policy), not as fixed behaviour, so a caller can vary them.
   - Report each year's marginal tax rate and the room left in the current
     bracket, so a caller (or a "fill the bracket" policy) can use it.
   - Keep `projectPortfolio` fast and pure, so it can be called thousands of
     times. The schedule-then-simulate split already allows building the
     schedule once.
5. **A possible later stage:** a separate, optional module, e.g.
   `searchPolicy(input, space, objective)`, that calls `projectPortfolio`
   over a grid or bisection and returns the best policy with its projection.
   It would sit beside the engine, not inside it, and would keep the
   no-dependency rule.
6. **Reckon could also check an optimizer.** An Owl-style schedule
   (conversions and withdrawals per year) could be replayed in Reckon as
   fixed inputs, to see how it holds up when returns don't match the ones it
   was optimized for. That is a use an optimizer can't serve itself.

If one day an exact optimum is needed, it is a different product: a planner
built on a solver, which could still use Reckon to explain and stress-test
its answer.

### What Reckon has already taken from Owl

Domain notes from this review are in
[design/drafts/accounts-taxes.md](../drafts/accounts-taxes.md) (cost
basis, the gross-up loop, unindexed thresholds, tax years past the tables,
wages versus contributions, filing status, RMD tables, 59½) and in the
roadmap's open questions in [design/README.md](../README.md#open-questions-across-stages)
(birth month, mortality, varying inflation, spending shape).
