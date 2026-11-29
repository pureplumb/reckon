# Stage 6: Accounts and Taxes

**Status:** Superseded by [checkpoint 1](../plan/checkpoint-1.md), which
splits this stage into stage 5 (accounts and RMDs) and stage 6 (federal
tax), and replaces decisions 4 (rates), 11 (ladders) and the fixed-point loop
(D4, D6, D8). Kept as input to those two drafts: its domain notes and the
TIPS ladder test case carry over. Delete it when both are approved.

*Original status:* Draft. An outline to record the ideas so far; the decisions at the
end are open. Depends on stage 2 (cash flows; see [decisions.md](../decisions.md#stage-2-cash-flows)) and stage 3
(household and age; see [decisions.md](../decisions.md#stage-3-household-and-age)).

Replaces the single portfolio balance with several **accounts** (traditional
IRA or 401k, Roth, taxable brokerage), and adds the rules that make them
different: withdrawal order, RMDs and taxes.

## Problem

A real portfolio is a set of accounts with different tax rules. The same
$40,000 of spending costs different amounts depending on where it comes from:
a traditional IRA withdrawal is taxed as income, a Roth withdrawal isn't, and
a taxable account is taxed only on its gains. Traditional accounts also force
withdrawals (RMDs) from a certain age.

Accounts and taxes are one stage because, **without taxes, multiple accounts
barely change the result**. A dollar from an IRA and a dollar from a Roth would
be the same, and the only difference would come from different return rates,
which would make withdrawal order matter for the wrong reason.

## Accounts and asset classes are different

- **Account type** (traditional, Roth, taxable) sets the **tax rules**.
- **Asset class** (stocks, bonds, cash) sets the **expected return and risk**.

An IRA can hold bonds, and a brokerage account can hold stocks. This stage
models accounts, each with a single blended return rate standing in for
whatever it holds. Allocation inside an account is out of scope (see below).

## Design outline

### Input

Following [architecture.md](../architecture.md#1-input-grouped-by-topic), this
stage changes the `portfolio` group and adds a `tax` group:

```ts
interface Account {
  id: string;                                  // unique
  type: "traditional" | "roth" | "taxable";
  owner?: string;                              // person id; required for traditional and Roth (RMDs, age rules)
  balance: number;                             // starting balance, >= 0
  returnRate: number;                          // expected return of what it holds; see Decision 4
}

interface ProjectionInput {
  timeline:    { startYear: number; years: number };
  assumptions: { inflationRate: number };     // returnRate moves to each account (Decision 4)
  portfolio:   { accounts: Account[] };       // replaces startBalance; total = sum of balances
  spending:    { annual: number };
  flows?:      CashFlow[];
  household:   { people: Person[] };          // from stage 3; may become required for RMDs
  tax:         { /* to be designed; see Decision 2 */ };
}

interface Contribution extends FlowBase {
  type: "contribution";
  account: string;       // id of the receiving account; see Decision 3
  indexing?: Indexing;
}

interface Distribution extends FlowBase {
  type: "distribution";  // a scheduled withdrawal from one account; see Decision 11
  account: string;       // id of the account it comes from
  indexing?: Indexing;   // default "none"; "inflation" for a TIPS ladder
}

type CashFlow = Contribution | Income | Distribution;
```

A `Distribution` takes a set amount from a named account each active year,
whatever the withdrawal order says. Its `amount` is in today's dollars like
every flow. The cash pays for spending like income, and is taxed by the
account's type. It exists for money that leaves an account on its own
schedule: a TIPS or bond ladder, a CD ladder, or a fixed draw a caller has
decided on. See the
[TIPS ladder test case](#test-case-a-tips-ladder-in-an-ira).

Topic folders: `topics/accounts/` (accounts, withdrawal order) and
`topics/tax/` (taxes, RMDs), per
[architecture.md](../architecture.md#topic-modules).

### What goes in the schedule and what goes in `simulate`

Following the rule in
[architecture.md](../architecture.md#2-the-schedule-everything-known-in-advance):
anything known in advance goes in `buildSchedule`; anything that depends on
the portfolio goes in `simulate`.

| Known in advance (schedule builders) | Depends on the portfolio (`simulate`) |
|---|---|
| Contributions to each account per year | Each account's balance |
| Scheduled distributions from each account per year | The distribution actually taken: capped at the account's balance |
| Each account's return rate per year (constant here; return sequences in stage 7) | Which accounts each withdrawal comes from |
| RMD percentage per year, from age and the IRS table | RMD amount: the percentage × last year-end traditional balance |
| Spending and income | Taxes on the withdrawals and income |
| Tax parameters per year: filing status, bracket edges, standard deduction, thresholds (Decisions 7, 9) | The gain share of a taxable withdrawal (Decision 5) |

The tax parameters are fixed by the input: filing status follows the
household (Decision 9), and each threshold is either indexed by
`inflationRate` or held at its statutory dollar amount (Decision 7). So a
`taxParamsFor` builder can put a full set of parameters on every row, and
`simulate` only applies them.

The RMD row shows the split: the schedule holds the **percentage**, and
`simulate` applies it to the **balance**. New builders: `returnRatesFor`,
`rmdPercentFor`; `flowsFor` gains contributions and distributions per
account.

### Simulation

`SimState.accounts`, introduced with a single account in stage 2, now holds
every account. This stage adds one year step and extends two others, in the
order set in
[architecture.md](../architecture.md#3-simulation-year-steps-in-a-fixed-order):

| Order | Step | Change in this stage |
|---|---|---|
| 1 | `depositContributions` | Deposits into each contribution's `account` |
| 2a | `takeDistributions` | **New.** Takes each scheduled distribution from its account, capped at the balance. Before RMDs, because distributions from a traditional account count toward its owner's RMD |
| 2b | `takeRmds` | **New.** For each owner: required = `s.rmdPercent` × the sum of last year-end balances of their traditional accounts (IRAs aggregate; Decision 6). Takes only `max(0, required - distributions already taken from those accounts)`. Before step 3, because RMDs count toward spending |
| 3 | `withdrawForSpending` | `need = spending + taxes - income - distributions - RMDs`. Withdraws across the accounts in the order (Decision 1), grossed up so that spending is still covered after tax. An account left out of the order is never drawn here (Decision 11) |
| 4 | `reinvest` | Also reinvests distributions and RMDs above what was needed, into the taxable account |
| 5 | `grow` | Each account at its own rate (`s.returnRates[id]`) |

#### The gross-up is a fixed point

The tax depends on how much is withdrawn and from which account, and the
amount withdrawn depends on the tax. A closed form exists only for a flat
rate. With brackets, and especially once Social Security taxability is
modelled, step 3 solves it by iteration within the year:

```
tax = 0
repeat:
  need       = spending + tax - income - distributions - rmds
  withdrawals = draw(need, order)          # per account, per Decision 1
  newTax     = taxOn(income, distributions, rmds, withdrawals, row.taxParams)
  if |newTax - tax| < tolerance: break
  tax = newTax
```

- Starting from 0, the tax rises each pass, and while the tax on one more
  withdrawn dollar is below $1 each pass adds less than the last, so the
  loop converges. It still needs a pass limit and a tolerance in dollars,
  both constants in `core`.
- **Social Security taxability is a second circularity.** The taxable share
  of benefits (up to 50%, then up to 85%) depends on "provisional income",
  which includes the withdrawals. It sits inside `taxOn`, so the same loop
  covers it. In the phase-in range each withdrawn dollar makes up to $0.85
  more of the benefit taxable, so the marginal rate is up to 1.85 × the
  bracket rate (about 41% in the 22% bracket). That's higher, but still
  below 100%, so the loop still converges, only more slowly.
- **Cliffs are different.** A threshold where a single dollar costs a fixed
  amount (Medicare IRMAA tiers, the ACA subsidy cliff) can make the loop
  bounce between two values. Neither is in this stage. When one arrives, it
  needs a bisection on `need` or a rule for which side of the cliff to
  settle on.
- The result stays deterministic: the same input takes the same passes.
- Tests: the cash equation must hold after the loop, with `taxes` equal to
  `taxOn` of the final withdrawals (within the tolerance), so a loop that
  stopped early fails it.

Owl, an open-source optimizer, handles the same problem across the whole
plan with what it calls a self-consistent loop (see
[learn-owl.md](../research/learn-owl.md#5-what-isnt-linear-the-self-consistent-loop)). A simulator
only needs it within one year, which is much simpler.

#### State the simulation keeps

Some steps need earlier years, so `SimState` gains a little history:

| Needs | Why | Stage |
|---|---|---|
| Each traditional account's last year-end balance | RMD = percentage × prior year-end balance | 6 |
| Each taxable account's cost basis | The gain share of a withdrawal (Decision 5) | 6 |
| MAGI of the last two years | Medicare IRMAA uses MAGI from two years earlier | later (Medicare) |

These are values the simulation produces, so they belong in `SimState`, not
the schedule.

### Equations

Both yearly equations in
[architecture.md](../architecture.md#4-two-equations-every-year) gain terms:

```
income + withdrawals + shortfall = spending + taxes + reinvested
endBalance = startBalance + contributions + reinvested - withdrawals + growth
```

- `withdrawals` now includes distributions, RMDs and the tax gross-up.
- `taxes` is no longer 0.
- `reinvested` includes distributions and RMDs above what was needed.
- The portfolio equation holds for each account and for the total.

`spending` keeps its meaning (what is spent on living), and `shortfall` is
still only unfunded spending.

### Output

- Each row gains per-account balances and withdrawals, keyed by account id.
  This is the point to group row fields (`row.balances`, `row.cash`), per
  [architecture.md](../architecture.md#5-output).
- `startBalance`, `endBalance` and `endBalanceReal` stay, as totals across
  accounts.
- New: taxes paid per year and in total, RMDs per year, and each
  distribution actually taken, keyed by flow id (it can be less than the
  scheduled amount if the account ran short; Decision 11).

## Test case: a TIPS ladder in an IRA

A required case for this stage, because commercial planners get it wrong.
ProjectionLab and Boldin users model a ladder as pension income, and Pralana
users as an annuity or a scheduled withdrawal. Each gets something wrong:
the ladder is missing from balances and from the IRA that RMDs are worked
out from, or the tool adds an RMD on top of the ladder's payout and empties
the IRA early. The CLI examples `cli/examples/tips-ladder*.json` show how
the current engine approximates it.

A TIPS ladder is not a pool of money with a return. It is a set of bonds
held to maturity that pays a known real amount each year, whatever markets
do. In this design it is:

- **an account** that holds only the ladder: `type: "traditional"`, `balance`
  equal to the ladder's cost, and `returnRate` equal to its real yield
  combined with inflation, `(1 + realYield) × (1 + inflationRate) - 1`;
- **a `Distribution`** from that account, with `indexing: "inflation"` and the
  ladder's real payout as `amount`, dated from the first rung to the last;
- **a withdrawal order** that leaves the ladder account out, so other spending
  never sells rungs early.

Example: Pat, born 1955 (RMDs from 73, in 2028), buys in 2026 a 15-rung
ladder paying $40,000 a year in today's dollars at a 2% real yield, with
2.5% inflation. The cost is $524,249.95. Pat also has a taxable account at
6%, and spends $70,000.

```ts
portfolio: { accounts: [
  { id: "tips-ira", type: "traditional", owner: "pat", balance: 524_249.95, returnRate: 0.0455 },
  { id: "brokerage", type: "taxable", balance: 500_000, returnRate: 0.06 },
] },
flows: [
  { id: "ladder", type: "distribution", account: "tips-ira", amount: 40_000,
    indexing: "inflation", fromYear: 2026, toYear: 2040 },
],
// withdrawal order: ["brokerage"]  (tips-ira left out)
```

What the tests must show:

1. **The ladder account ends at $0** after the 2040 rung, within a cent, and
   its real balance falls by $40,000 a year. The same check as
   `cli/examples/tips-ladder-only.json` today.
2. **The payout doesn't depend on markets.** The distribution is
   `40,000 × 1.025^(year - 1)` every year ($40,000 in 2026, $56,518.95 in
   2040). Changing the brokerage account's return leaves every `tips-ira` row
   unchanged.
3. **No RMD on top of the ladder.** From 2028, the required amount on
   `tips-ira` is under $20,000 a year, and the ladder pays more than $42,000,
   so `takeRmds` takes nothing extra in any year. A variant with a second
   traditional IRA checks the aggregation: the RMD is worked out on both
   balances, the ladder's payout counts toward it, and only the rest is
   taken.
4. **The whole payout is ordinary income**, principal and inflation
   adjustment, because the account is traditional. In a taxable account the
   yearly inflation adjustment to principal would be taxed before it is paid,
   which this stage doesn't model (see Out of scope).
5. **Other spending never touches the ladder.** The $70,000 spending is
   more than the payout, and the rest comes from `brokerage` only.
6. Both yearly equations hold for each account and for the total.

## Out of scope

- **Asset allocation inside an account** (e.g. 60% stocks, 40% bonds) and
  rebalancing. A lot of complexity for little extra accuracy with constant
  returns. Revisit with stage 7 (varying returns), where allocation affects
  risk.
- **Roth conversions.** A likely later stage once taxes exist.
- **Account types beyond the three** (HSA, 529, annuities).
- **Holding individual bonds.** A ladder is modelled as an account with a
  return and a scheduled distribution, not as separate bonds with prices.
  Selling a rung before it matures, and the market price it would fetch,
  are out of scope.
- **TIPS phantom income in a taxable account**: the yearly tax on inflation
  added to principal before it's paid. Holding the ladder in an IRA, the
  usual choice, avoids it.

## Decisions

Open.

1. **Default withdrawal order.** Taxable, then traditional, then Roth (the
   common default, so tax-free growth lasts longest), or proportional across
   accounts? Should the caller be able to set the order?
2. **How taxes are modelled.** A single effective tax rate first, or federal
   brackets from the start? Brackets change every year and differ by filing
   status. State taxes?
   *Note:* brackets need the gross-up loop (see
   [Simulation](#the-gross-up-is-a-fixed-point)); a flat rate doesn't
   (`withdrawal = need / (1 - rate)`). The step can be written for brackets
   from the start, with a flat rate as one bracket.
3. **Contributions with no `account`.** Required once there are several
   accounts, or default to the first account?
4. **Return rate per account or for the whole portfolio.** Per account is more
   flexible; a single portfolio rate with all accounts growing alike is
   simpler and avoids return differences distorting withdrawal order.
   *Note:* Owl gives each account an asset allocation and takes returns per
   asset class. That matters most with varying returns (stage 7).
   *Leaning:* **per account.** A single portfolio rate can't model the
   [TIPS ladder case](#test-case-a-tips-ladder-in-an-ira): the ladder's
   account must grow at its real yield plus inflation while the rest grows at
   a market return. A blended rate is wrong from year 2 on, because the
   ladder's share of the total falls every year. The risk the option warned
   about, return differences steering withdrawal order, is handled by the
   caller setting the order (Decision 1) and by distributions (Decision 11)
   bypassing it.
5. **Taxable accounts.** Tax only the gains, which needs cost-basis tracking,
   or treat a fixed share of each withdrawal as gains?
   *Leaning:* the **average-cost method** (the one Owl uses). Each taxable
   account carries a `basis`. A withdrawal realizes
   `gain = withdrawal × (balance - basis) / balance` and takes the same
   share of the basis away. Contributions, and reinvested surplus or RMDs,
   add to the basis dollar for dollar. Input gets an optional
   `costBasis` per taxable account, defaulting to the balance (no embedded
   gain), which is conservative only if the caller's account has no gains,
   so the default needs documenting. All gains are long-term. FIFO, lots and
   tax-loss harvesting are out of scope.
6. **RMD rules.** The starting age depends on birth year, so this needs stage 3
   (age); RMDs use the account owner's `birthYear`. How much of the IRS rules to model (inherited accounts, still
   working)?
   *Notes:* start age 72 for those born 1949–1950, 73 for 1951–1959, 75 for
   1960 and later (SECURE 2.0). The divisor comes from the Uniform Lifetime
   Table (IRS Pub. 590-B, Table III), applied to the prior year-end balance.
   The Joint Life and Last Survivor Table (Table II) applies when the spouse
   is the sole beneficiary and more than 10 years younger. Leaning: model
   both tables, leave out inherited accounts and the still-working
   exception.
   *Aggregation:* an owner's RMD is worked out on the total of their IRAs
   and may be taken from any of them; 401(k)s are worked out and taken one
   by one. This stage has one `traditional` type, so the simplest rule is to
   treat all of an owner's traditional accounts as IRAs and aggregate them.
   Distributions from those accounts count toward the RMD, so only the rest
   is taken (step 2b). Splitting `traditional` into `ira` and `401k` can come
   later if callers need it.
7. **Tax years past the published tables.** Brackets, deductions and limits
   are published one year at a time, but a projection runs for decades, and
   the engine has no clock. Options: (a) keep tables keyed by tax year in
   `core` or `topics/tax`, and for later years index the latest values by
   the plan's `inflationRate`; (b) take the parameters as input. *Leaning:*
   **a**, with **b** later as an override. Each parameter is tagged with how
   it moves:
   - **Indexed:** bracket edges, standard deduction, IRMAA tiers.
   - **Fixed by law, never indexed:** the NIIT thresholds ($200k single,
     $250k joint) and the Social Security taxability thresholds ($25k/$34k
     single, $32k/$44k joint). Indexing these by mistake is a classic error,
     so each needs a test.
   - **Indexed by a different measure:** the Social Security wage base
     follows wages, not prices. Holding it at its last real value is an
     approximation that should be documented.

   The tables need a yearly update. A checklist in `design/` (Owl keeps one
   in `info/year-end-update.md`) keeps that from being forgotten.
8. **Wages versus contributions.** Stage 3 noted that wages may become
   `source: "wages"`. A 401k contribution comes out of pay. If wages are
   gross and the contribution is also deposited from outside, the same
   dollars count twice: once as income that pays for spending, and again as
   a deposit. Options: (a) wages are net of pre-tax contributions, as Owl's
   are (its issue #221 came from this); (b) a contribution can name a
   wage flow as its source, and the engine nets it. *Leaning:* **a** now,
   documented on the field; **b** if callers need gross pay for payroll tax.
9. **Filing status per year.** Stage 3 decision 6 deferred this here.
   *Leaning:* derive it in the schedule: married filing jointly while both
   people are alive, single after. Until stage 4 adds mortality, it's MFJ for
   a two-person household and single for one. An optional per-year override
   can come later. Head of household is out of scope.
10. **Age 59½.** The early-withdrawal penalty (10% before 59½) is a
    half-year age, but stage 3 works in whole years. Options: (a) treat 59½
    as "age 60 in this calendar year" (conservative: it may charge a penalty
    a few months too long); (b) add `birthMonth?` to `Person` (see the
    roadmap note in [README.md](../README.md#open-questions-across-stages)).
    *Leaning:* **a** in this stage, unless stage 4 adds `birthMonth`.
11. **Scheduled distributions.** A ladder needs money to leave an account on
    its own schedule, which the withdrawal order can't express. Sub-questions:
    - *A new flow type or a field on the account?* A `Distribution` flow
      reuses the flow dates, ages, indexing and per-flow output, and an
      account can have several (two ladders, or a ladder ending and a fixed
      draw starting). *Leaning:* a flow.
    - *Keeping the order away from the account.* Options: (a) an account left
      out of the withdrawal order is never drawn by step 3; (b) a flag on the
      account. *Leaning:* **a**. It needs no new field, but it needs a rule
      for an order that leaves out every account with money in it: that's a
      shortfall, not an error.
    - *An account that runs short.* A ladder priced correctly never does, but
      a wrong cost or return can make it. Take what's there, report the
      amount actually taken under the flow's id, and treat the missing cash
      like any other unfunded need: it comes from the order, or becomes
      shortfall. Not a validation error, because it depends on the balance.
    - *A distribution above what's needed* is reinvested in the taxable
      account, like an RMD above need.

## Changes to reference docs

To be listed once the design is settled. Expected: `portfolio.startBalance`
and `assumptions.returnRate` replaced by `portfolio.accounts` in
**projection.md** (breaking changes), the `Distribution` flow there, new `tax`
group and account, contribution and distribution rules in **validation.md**
(a distribution's `account` must exist), the new modules and steps 2a and
2b in **architecture.md**, and the stage status in **README.md**.
