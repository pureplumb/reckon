# The Math Behind Reckon

A field guide to every equation in [checkpoint-1.md](../plan/checkpoint-1.md)
(cited as **§n**), plus the math the design relies on without spelling out.
Each idea is a **card**:

> **In one line:** what it says, in words.

then the formula, **Where** (what every symbol in it means), where it comes
from, a number you can check, and where Reckon uses it. Every example number
was computed, not estimated.

Each card defines its own symbols, so it can be read on its own. The
[symbol index](#symbol-index) at the end collects them.

---

## The map

Everything is built from three ideas. Read top to bottom; each card uses only
the ones above it.

```
  COMPOUNDING ───────────► DISCOUNTING (present value)
      │                         │
      ├─► inflation & the       ├─► annuity factor ä ──► ladders · VPW/ABW · floor cost · funded ratio
      │   price index           ├─► mortgage payment
      ├─► real vs nominal       └─► solving for a yield
      │
  CONSERVATION (money in = money out) ──► the two equations · the ledger · basis
      │
  PIECEWISE-LINEAR FUNCTIONS ──► brackets · LTCG stacking · SS taxability · phase-outs
      │
      └─► MONOTONE ROOT-FINDING (bisection) ──► the tax gross-up · bracket-filling conversions
                                                                        │
  TABLES & FACTORS (RMD, SS claiming, IRMAA) ───────────────────────────┤
                                                                        ▼
  RISK (geometric mean, random returns, percentiles) ──► scenarios ──► tests that prove it all
```

| Part | Cards |
|---|---|
| [A. Money over time](#a-money-over-time) | 1–6 |
| [B. Streams of payments](#b-streams-of-payments) | 7–12 |
| [C. Keeping the books](#c-keeping-the-books) | 13–15 |
| [D. Tax as a function](#d-tax-as-a-function) | 16–21 |
| [E. Rules from tables](#e-rules-from-tables) | 22–25 |
| [F. Solving equations](#f-solving-equations) | 26–28 |
| [G. Risk and scenarios](#g-risk-and-scenarios) | 29–33 |
| [H. The math of testing](#h-the-math-of-testing) | 34–37 |
| [Traps](#traps-the-mistakes-this-math-prevents) and [symbols](#symbol-index) | |

---

## A. Money over time

### 1. Compound growth

> **In one line:** growth earns growth, so money multiplies by `(1 + r)` each year.

```
B_n = B_0 × (1 + r)^n
```

**Where**
- `B_0`: the balance you start with
- `r`: the yearly rate of return, as a decimal (`0.05` = 5%)
- `n`: the number of years it grows
- `B_n`: the balance after `n` years

- **From:** apply `B → B(1 + r)` once per year, `n` times.
- **Example:** $1,000 at 5% for 3 years → 1,000 × 1.157625 = **$1,157.63**
  (not $1,150: the extra $7.63 is interest on interest).
- **Used in:** `grow` (§5.3, step 10); every other card.

### 2. Inflation and the price index

> **In one line:** a price index is compounding applied to prices; it lets inflation change every year.

```
I_1 = 1
I_{n+1} = I_n × (1 + i_n)
```

**Where**
- `n`: the projection year (1 = the first year of the plan)
- `I_n`: the price index at the start of year `n`: how many of that year's
  dollars buy what $1 bought at the start of year 1 ("today")
- `I_1 = 1`: today's prices are the baseline
- `i_n`: the inflation rate during year `n` (may differ every year)

- **From:** card 1 with a different rate each year. With constant `i`,
  `I_n = (1 + i)^(n−1)`. Reckon builds it as the running product
  (`priceIndexes` in `topics/assumptions/schedule.ts`).
- **Example:** 3% then 4% inflation: `I_2 = 1.03`, `I_3 = 1.03 × 1.04 =
  1.0712`. A $100 cost today costs $107.12 at the start of year 3.
- **Why it matters:** `(1 + i)^n` silently assumes `i` never changes. The
  running product doesn't, so stage 10's varying inflation needs no rewrite
  (§5.1, decision D3).
- **Used in:** every "today's dollars" input becomes `amount × I_n`.

### 3. Real vs nominal (the Fisher relation)

> **In one line:** a real rate is what's left of a nominal rate after inflation, and you combine them by multiplying, not adding.

```
(1 + nominal) = (1 + real) × (1 + i)        exact
nominal ≈ real + i                           only for small rates
```

**Where**
- `nominal`: the rate in actual dollars (what a statement shows)
- `real`: the rate in buying power (today's dollars)
- `i`: the inflation rate over the same year

- **From:** Irving Fisher (1896). One dollar grows to `1 + nominal`; it buys
  `(1 + nominal)/(1 + i)` of today's goods.
- **Example:** 5% nominal at 3% inflation is **1.942%** real, not 2%.
  Over 30 years the shortcut overstates real wealth by 1.7%.
- **Used in:** market returns are entered real and become nominal each year
  (§4.6); TIPS ladder rates (§4.3).

### 4. Converting to today's dollars

> **In one line:** divide by the price index *at the moment the money exists*.

```
start-of-year amount:  xReal = x / I_n
end-of-year balance:   BReal = B / I_{n+1}
```

**Where**
- `x`: an amount that moves at the start of year `n` (spending, income), in
  that year's dollars
- `B`: a balance measured at the end of year `n`, in that moment's dollars
- `I_n`: the price index at the start of year `n` (card 2)
- `I_{n+1}`: the index at the start of year `n + 1`, which is the end of year `n`
- `xReal`, `BReal`: the same amounts in today's dollars

- **Why two forms:** in Reckon money moves at the start of year `n` but the
  balance is measured at its end, one year of inflation later. Mixing them up
  is an off-by-one-year error worth one year's inflation.
- **Example:** a $1,030,000 balance at the end of year 1 with 3% inflation is
  1,030,000 / 1.03 = **$1,000,000** in today's dollars.
- **Used in:** every `…Real` field (§9); the summary totals in real dollars
  (§9.3), because adding 2026 dollars to 2056 dollars is adding different
  units.

### 5. Discounting (present value)

> **In one line:** discounting is compounding run backwards: what a future amount is worth today.

```
PV = F / (1 + r)^n = F × v^n
varying rates: PV = F / [(1 + r_1)(1 + r_2)…(1 + r_n)]
```

**Where**
- `F`: an amount to be received in the future
- `n`: how many years from now it arrives
- `r`: the discount rate: the yearly return you could earn instead
- `v`: shorthand for `1/(1 + r)`, the value today of $1 a year from now
- `r_1 … r_n`: the rate in each of the `n` years, when they differ
- `PV`: the present value: what `F` is worth today

- **The rate matters:** discount at the *safe* rate when the amount is
  certain (a pension, a TIPS rung). That's the planning rate (§6.1, D5).
- **Example:** $10,000 in 10 years at 2% real is worth **$8,203.48** today.
- **Used in:** cards 7–11, the economic balance sheet (§9.2).

### 6. Timing conventions (and their bias)

> **In one line:** "at the start of the year" vs "spread through the year" changes results by about half a year of return.

```
bias ≈ amount × r / 2   per year
```

**Where**
- `amount`: money moved during the year (a contribution or withdrawal)
- `r`: the yearly return
- `r / 2`: money spread evenly across a year is invested, on average, for
  half of it, so it earns about half the year's return

- **Example:** a $10,000 contribution at 5% counted at 1 January earns $500;
  spread through the year it earns about $250. Reckon overstates by
  **≈ $250/year**, while start-of-year *withdrawals* understate by the same
  logic. Small, known and disclosed (§13).

---

## B. Streams of payments

### 7. The annuity factor `ä` (the workhorse)

> **In one line:** `ä(r, N)` is what it costs today to receive $1 at the start of each of the next `N` years.

```
ä(r, N) = 1 + v + v² + … + v^(N−1)
        = (1 − v^N) / d
ä(0, N) = N
a(r, N) = ä(r, N) / (1 + r)
```

**Where**
- `r`: the yearly interest (discount) rate
- `N`: the number of yearly payments
- `v`: `1/(1 + r)`, the value today of $1 paid in one year (card 5)
- `v^k`: the value today of $1 paid in `k` years; the first payment is now
  (`v⁰ = 1`) and the last is in `N − 1` years
- `d`: `r/(1 + r)`, interest charged *in advance* (equal to `1 − v`)
- `ä(r, N)`: "a-double-dot", the **annuity-due** factor: payments at the
  *start* of each year (how Reckon moves money)
- `a(r, N)`: the **annuity-immediate** factor: payments at the *end* of each
  year (how loans work, card 11)

- **From:** the geometric series `1 + x + … + x^(N−1) = (1 − x^N)/(1 − x)`
  with `x = v`, and `1 − v = d`.
- **The recursion (Lemma, §7.2):** split off the first payment:
  `ä(r, N) = 1 + ä(r, N−1)/(1 + r)`. In words: N payments = one payment now,
  plus N − 1 payments starting a year from now.
- **Check:** `ä(4%, 3) = 1 + 1/1.04 + 1/1.04² = 2.886095` by the sum and by
  the formula.
- **Used in:** ladders (8), VPW/ABW (9), floor cost (10).

### 8. A ladder's balance is its present value

> **In one line:** a bond ladder is worth the discounted sum of the rungs it hasn't paid yet.

```
B_n = Σ_{k ≥ n} P_k × v^(k − n)
B_{n+1} = (B_n − P_n)(1 + y)
```

**Where**
- `n`: the current year of the projection
- `k`: a counter for the years still to come, running from `n` to the year
  of the last rung; the `Σ` adds one term per remaining rung
- `P_k`: the rung paid in year `k`: the amount the bond maturing that year
  pays out (in real dollars for TIPS)
- `P_n`: this year's rung, the one about to be paid
- `k − n`: how many years from now rung `k` pays (0 for this year's rung)
- `y`: the ladder's yield: real for TIPS, nominal for Treasuries or CDs
- `v`: `1/(1 + y)`, discounting one year at the ladder's yield
- `B_n`: the ladder's value at the start of year `n`, before paying `P_n`
- `B_{n+1}`: its value at the start of next year

- **Why the recurrence follows:** subtract `P_n` (the `k = n` term), multiply
  what's left by `(1 + y)`: each exponent drops by one, which is the
  definition of `B_{n+1}`. After the last rung the sum is empty: **exactly 0**.
- **Example:** 15 rungs of $40,000 real at 2% cost `40,000 × ä(2%, 15)` =
  **$524,249.95**; running the recurrence ends at `4.5 × 10⁻¹⁰` (zero).
- **Used in:** §4.3. It's why a ladder "can't run short".

### 9. VPW / ABW: spend the balance as an annuity

> **In one line:** each year, spend what a fair annuity bought with today's balance would pay.

```
w_k = B_k / ä(r, N − k)
```

**Where**
- `N`: the total number of years in the horizon (e.g. 30, to the planning age)
- `k`: years elapsed since the plan began: 0 in the first year, `N − 1` in the last
- `N − k`: years remaining, counting this one
- `B_k`: the portfolio balance at the start of year `k`
- `r`: the return the rule assumes (the safe rate, or an expected rate)
- `ä(r, N − k)`: the cost of $1 a year for the remaining years (card 7)
- `w_k`: the amount to spend from the portfolio in year `k`

| Property | Why it holds |
|---|---|
| Constant spending if returns equal `r` | By the recursion in card 7, `B_{k+1}/ä(N−k−1) = B_k/ä(N−k)` |
| Never withdraws more than the balance | `ä ≥ 1`, so `w_k ≤ B_k` |
| Spends everything by year N | `ä(r, 1) = 1`, so the last year takes all of it |

- **From:** Bogleheads VPW (a table of these percentages); ABW is the same
  with any rate; Waring & Siegel's ARVA uses the TIPS yield as `r`.
- **Example:** $657,334.23 over 30 years at 4% → `1/ä = 0.0556059` →
  **$36,551.64**, the same every year if returns are 4%. After a −20% first
  year it resets once to $28,116.64 and stays there.
- **The trade:** zero chance of running out; all the risk shows up as spending
  that moves (§7.2).

### 10. Floor cost and funded ratio

> **In one line:** the floor's cost is the present value of the essential spending guaranteed income won't cover; the funded ratio is how many times over you can pay it.

```
gap_n       = max(0, floor_n − guaranteed_n)
floorCost   = Σ_n gap_n × v_safe^n
fundedRatio = (investable + PV guaranteed) / PV floor
```

**Where**
- `n`: years from now (0 = this year)
- `floor_n`: essential spending in year `n`, in today's dollars
- `guaranteed_n`: guaranteed income in year `n` (Social Security, pensions,
  annuities)
- `gap_n`: the part of the floor that income doesn't cover (never negative)
- `v_safe`: `1/(1 + r_safe)`, discounting at the safe real yield (TIPS)
- `floorCost`: what it costs today to fund every future gap safely; for a
  level gap, `gap × ä(r_safe, N)` (card 7)
- `investable`: today's market, cash and ladder balances
- `PV guaranteed`, `PV floor`: present values (card 5) of all future
  guaranteed income and all future essential spending

- **Example (§7.4):** a $15,000 gap for 30 years at 2% = 15,000 × 22.84438 =
  **$342,665.77**. A $1M portfolio covers it ~2.9×.
- **Reading it:** a funded ratio above 1 means essentials are safe whatever
  markets do. That's what liability-driven investing means.

### 11. Loan payment and balance (amortization)

> **In one line:** a level loan payment is the annuity whose present value equals what you borrowed.

```
pmt = L × r / (1 − (1 + r)^−n)  = L / a(r, n)
L_{k+1} = L_k × (1 + r) − pmt
```

**Where**
- `L`: the amount borrowed (or owed today)
- `r`: the loan's yearly interest rate (nominal)
- `n`: the term: number of yearly payments left
- `pmt`: the level yearly payment, the same nominal amount every year
- `a(r, n)`: the annuity-immediate factor (card 7): payments at year end
- `k`: payments made so far
- `L_k`: the balance still owed after `k` payments (`L_0 = L`)

- **Example:** $250,000 at 6.5% for 15 years = **$26,588.20/year**; the
  balance recurrence reaches 0 at year 15. At 2.5% inflation the last
  payment is worth $18,817 in today's dollars: a fixed nominal payment
  shrinks in real terms.
- **Watch the convention:** loans pay in arrears (card 7's `a`), and the model
  moves money at the start of a year. Each stage draft must say which model
  year a payment lands in.

### 12. Solving for a yield (internal rate of return)

> **In one line:** given a price and payments, find the rate that makes their present value equal the price.

```
find y such that  Σ_k P_k × (1 + y)^−k = price
```

**Where**
- `price`: what was paid today (the ladder's `cost`)
- `k`: years from now that a payment arrives (0 = now)
- `P_k`: the payment received in `k` years
- `y`: the unknown yield: the rate that makes the two sides equal

- **No formula exists** for general cash flows, but the left side *falls*
  steadily as `y` rises, so bisection (card 26) always finds it.
- **Example:** a $524,249.95 cost for 15 rungs of $40,000 (first one now) →
  bisection gives **y = 2.0000%**.
- **Used in:** the ladder `cost` check (§4.3) and its disclosure.

---

## C. Keeping the books

### 13. Conservation: the two equations

> **In one line:** money is never created or destroyed: it only moves, or grows.

```
household:  income + withdrawals + shortfall = spending + taxes + reinvested
account:    end = start + Σ in − Σ out + growth
```

**Where**
- `income`: money the household receives this year (Social Security,
  pensions, wages, ladder rungs)
- `withdrawals`: money taken out of accounts to spend (including RMDs)
- `shortfall`: spending that couldn't be paid for
- `spending`: what is spent on living
- `taxes`: federal and state tax paid this year
- `reinvested`: income left over and put back into an account
- `start`, `end`: an account's balance at the start and end of the year
- `Σ in`: everything deposited into it (contributions, reinvestment, conversions in)
- `Σ out`: everything taken out (withdrawals, conversions out)
- `growth`: the investment return earned (can be negative)

- **From:** double-entry bookkeeping (Pacioli, 1494): every movement is a
  debit in one place and an equal credit in another.
- **Why it's powerful:** a bug almost always moves money that isn't matched,
  so the equations fail. Checking them on every row of every test catches
  feature-interaction mistakes no single test anticipates.

### 14. The ledger and the trial balance

> **In one line:** record every movement as `(from, to, amount)`, and both equations become a property of the record.

```
for every node X:  start_X + Σ_{to = X} amount − Σ_{from = X} amount = end_X
Σ over all nodes of (end_X − start_X) = 0
```

**Where**
- **node**: anywhere money can be: an account, the household, `world`
  (outside sources and spending), `market` (growth), `irs`, `state`
- `X`: any one node
- **entry**: one movement `(from, to, amount)`
- `Σ_{to = X} amount`: the total of entries arriving at `X`
- `Σ_{from = X} amount`: the total of entries leaving `X`
- `start_X`, `end_X`: `X`'s balance at the start and end of the year

- **Why it's stronger than totals:** money moved from IRA to Roth by
  mistake keeps the total right but breaks two node balances (§5.2).
- **Used in:** `move`, the per-account checks, `explain`, `diffResults`.

### 15. Average-cost basis

> **In one line:** every dollar in a taxable account is part original money (basis) and part gain, in the same proportion.

```
gain realized   = w × (B − K) / B
basis after     = K × (1 − w / B)
```

**Where**
- `B`: the taxable account's balance before the withdrawal
- `K`: its cost basis: money put in (and reinvested) that hasn't been taxed
  as gain or withdrawn
- `B − K`: the unrealized gain in the account
- `(B − K) / B`: the share of each dollar that is gain
- `w`: the amount withdrawn
- `w / B`: the fraction of the account withdrawn

- **Invariant:** a withdrawal leaves the basis *ratio* `K/B` unchanged;
  only deposits change it (they add to `K` and `B` equally).
- **Example:** `B = 100k`, `K = 60k`, withdraw 10k → **$4,000 gain**, basis
  $54,000; the ratio is still 0.6.
- **Used in:** §5.6.

---

## D. Tax as a function

### 16. Progressive brackets are piecewise linear

> **In one line:** each slice of income is taxed at its own rate, so tax is a sum of straight lines that bend at each threshold.

```
tax(x) = Σ_t rate_t × clamp(x − lo_t, 0, hi_t − lo_t)
```

**Where**
- `x`: taxable income (after deductions)
- `t`: a counter over the brackets (10%, 12%, 22%, …)
- `lo_t`, `hi_t`: the bottom and top of bracket `t` (`hi` is ∞ for the last)
- `rate_t`: the rate for income inside bracket `t`
- `clamp(z, 0, width)`: `z` limited to between 0 and `width`; here, how much
  of `x` falls inside bracket `t`
- **marginal rate**: the rate on the next dollar (the slope of `tax(x)`)
- **average rate**: `tax(x) / x`

- **Illustrative brackets** (not real law): 10% to $20k, 20% to $80k, 30% above.
  `tax(50,000) = 2,000 + 6,000 = $8,000`. Marginal 20%, average 16%.
- **Myth this kills:** "a raise can push me into a higher bracket and cost
  me money". Only the dollars above the threshold pay the higher rate.
- **Used in:** federal and state tax (§4.8, §5.5).

### 17. Stacking capital gains

> **In one line:** gains sit *on top of* ordinary income, and fill the 0/15/20% gain brackets from that height.

```
gains taxed in a band = overlap of [ordinary, ordinary + gains] with that band
```

**Where**
- `ordinary`: taxable ordinary income (wages, pensions, IRA withdrawals, the
  taxable part of Social Security), after deductions
- `gains`: long-term capital gains plus qualified dividends
- `[ordinary, ordinary + gains]`: the stretch of income the gains occupy
- **band**: one of the capital-gains rate ranges (0%, 15%, 20%)

- **Example (illustrative 0% band up to $90k):** ordinary $70k, gains $40k →
  gains occupy $70k–$110k: $20k at 0%, $20k at 15%.
- **Consequence:** an extra dollar of IRA withdrawal can *also* push a dollar
  of gain from 0% to 15%. The effective marginal rate is higher than either
  bracket alone, which is why the solve (card 27) evaluates the whole return.

### 18. Social Security taxability (provisional income)

> **In one line:** up to 85% of benefits become taxable as other income rises, through two fixed thresholds.

```
PI = other + exempt + ½ × SS
PI ≤ b1:        taxable = 0
b1 < PI ≤ b2:   taxable = min(½·SS, ½·(PI − b1))
PI > b2:        taxable = min(0.85·SS, 0.85·(PI − b2) + min(½·SS, m))
```

**Where**
- `SS`: Social Security benefits received in the year
- `other`: all other income in AGI (pensions, IRA withdrawals, wages, gains)
- `exempt`: tax-exempt interest (e.g. municipal bonds), which still counts here
- `PI`: provisional income, the test amount
- `b1`, `b2`: the two base amounts: **$32k / $44k** married filing jointly,
  **$25k / $34k** single
- `m`: the most the 50% layer can add: `½ × (b2 − b1)` = $6,000 joint,
  $4,500 single
- `taxable`: the part of `SS` added to taxable income

- **From:** IRS Pub. 915 worksheet. The thresholds date from 1983 and 1993
  and are **never indexed** (card 36's test).
- **Example (MFJ):** SS $40,000, other income $40,000 → `PI = 60,000` →
  `0.85 × 16,000 + 6,000` = **$19,600 taxable**.
- **The "tax torpedo":** in that zone one more dollar of income makes $0.85
  more of SS taxable (computed: +0.85). Taxable income rises $1.85, so a 22%
  bracket acts like **40.7%**.

### 19. Phase-outs bend the slope

> **In one line:** a benefit that shrinks as income rises is a hidden tax on each extra dollar.

```
deduction = max(0, D − p × max(0, MAGI − T))
extra marginal rate = p × bracket rate
```

**Where**
- `D`: the full deduction (or credit) before any phase-out
- `MAGI`: modified adjusted gross income, the income the rule tests
- `T`: the income where the phase-out starts
- `MAGI − T`: how far income is past the start (0 if below it)
- `p`: the phase-out rate: how much deduction is lost per dollar over `T`
- **bracket rate**: the marginal rate from card 16

- **Example:** the 2025–2028 senior deduction (`D = $6,000` per person,
  `p = 6%`, `T = $75k` single / $150k joint; verify against current law)
  adds 6% × 22% = **1.3 points** in the 22% bracket.

### 20. Thresholds and cliffs

> **In one line:** a threshold changes the *slope*; a cliff makes the *value* jump.

| Kind | Shape | Example | Effect on solving |
|---|---|---|---|
| Bracket edge | kink | 12% → 22% | Fine: still continuous |
| Surtax over a threshold | kink | NIIT 3.8% over $200k/$250k (not indexed) | Fine |
| Cliff | jump | IRMAA tier, ACA subsidy cliff | Breaks continuity |

**Where**
- **kink**: the line bends but doesn't break; one more dollar costs a little more
- **jump**: one more dollar can cost hundreds or thousands
- **NIIT**: the 3.8% net investment income tax
- **IRMAA**: income-related monthly adjustment amount, a Medicare premium
  surcharge set in tiers of MAGI
- `MAGI_{n−2}`: modified AGI from two years before year `n`

- **Why IRMAA isn't a problem in-year:** year `n`'s tier depends on
  `MAGI_{n−2}`, so in year `n` it's an already-known number (§5.5). Year
  `n`'s income moves year `n + 2`'s premium; the headroom output says by how
  much (§9.1).

### 21. Scaling and indexing (homogeneity)

> **In one line:** if every income *and* every threshold doubles, the tax doubles exactly.

```
tax(k·x ; k·θ) = k × tax(x ; θ)
```

**Where**
- `x`: taxable income
- `θ` (theta): all the tax law's dollar thresholds (bracket edges, deductions)
- `k`: a scale factor (e.g. 2 for doubling, or a price index for inflation)
- `tax(x ; θ)`: the tax on `x` under thresholds `θ`

- **From:** each piece of card 16 is linear in `(x, lo, hi)` together.
- **Check:** illustrative brackets, `x` doubled to $100k with thresholds
  doubled → **$16,000 = 2 × $8,000**. With thresholds *not* doubled → $20,000.
  That extra $4,000 is **bracket creep**: what an unindexed threshold does in
  every year of a long projection.
- **Used in:** the metamorphic tests (§10.3) and extrapolating tax tables
  past the last published year by the price index (§4.8).

---

## E. Rules from tables

### 22. Required minimum distribution

> **In one line:** from a set age, withdraw at least last year's balance divided by a life-expectancy factor.

```
RMD_n = B_{n−1} / divisor(age_n)
```

**Where**
- `n`: the calendar year of the distribution
- `B_{n−1}`: the total of the owner's traditional IRA balances on
  31 December of the year before
- `age_n`: the age the owner reaches in year `n`
- `divisor(age)`: the factor for that age from the IRS table, roughly the
  remaining life expectancy in years
- `RMD_n`: the least the owner must withdraw in year `n`

- **From:** IRS Pub. 590-B; the Uniform Lifetime Table (Table III), or the
  Joint Life table (Table II) for a spouse more than 10 years younger. Start
  age 73 or 75 depending on birth year (SECURE 2.0).
- **Example:** $200,000 at 75 (divisor 24.6) → **$8,130.08**.
- **Intuition:** `1/divisor` is roughly "spread it over your remaining
  expected life"; it rises each year (4.1% at 75, ~8% by 90).

### 23. Social Security claiming factors

> **In one line:** claim early and the benefit falls by a fixed amount per month; wait and it rises.

```
early:    reduction = 5/9% × min(m, 36) + 5/12% × max(0, m − 36)
delayed:  increase  = 2/3% × m                (only up to age 70)
benefit = PIA × (1 − reduction)   or   PIA × (1 + increase)
```

**Where**
- `PIA`: primary insurance amount: the monthly benefit at full retirement
  age, shown on the SSA statement
- **FRA**: full retirement age, 66 to 67 depending on birth year
- `m`: the number of months between claiming and FRA (before it for
  `early`, after it for `delayed`)
- `min(m, 36)`: the first 36 months early, reduced at 5/9% each
- `max(0, m − 36)`: any months beyond those, reduced at 5/12% each

- **Check (FRA 67):** at 62, `m = 60` → 20% + 10% = 30% off → **70% of PIA**;
  at 70, `m = 36` → +24% → **124%**.
- **Spousal:** up to 50% of the other's PIA; early reduction 25/36% per month
  for the first 36, then 5/12%; no delayed credits. At 62 → **32.5%** of the
  other's PIA.
- **Survivor:** the larger of own and the deceased's benefit, at least 82.5%
  of the deceased's PIA if they claimed early.
- **Why delaying is longevity insurance:** +8% a year, for life, indexed, is
  hard to buy anywhere else.

### 24. COLAs and indexing variants

> **In one line:** each pension's growth is a rate rule applied with card 2.

| Rule | Growth in year `n` |
|---|---|
| `"none"` | 0 (fixed nominal: shrinks in real terms) |
| `"inflation"` | `i_n` |
| `{ rate }` | the fixed rate |
| `{ inflationCap: c }` | `min(i_n, c)` |
| `{ inflationMinus: d }` | `max(0, i_n − d)` |
| `dollars: "atStart"` | growth counted from the first payment, not from today |

**Where**
- **COLA**: cost-of-living adjustment, the yearly increase to a benefit
- `i_n`: inflation in year `n` (card 2)
- `rate`: a fixed yearly increase written into the contract
- `c`: the cap: the most the COLA can be in a year
- `d`: an amount knocked off inflation each year (some public pensions)

- **Example:** a cap of 2% in a 3% inflation year → 2% increase; the pension
  loses 1% of buying power that year.

### 25. Survival probabilities (for planning ages)

> **In one line:** a couple's plan must last until the *second* death, which is later than either person's.

```
P(at least one alive at t) = 1 − (1 − p_1)(1 − p_2)
```

**Where**
- `t`: a future age or year
- `p_1`, `p_2`: each spouse's chance of being alive at `t`
- `1 − p`: the chance that person has died by `t`
- `(1 − p_1)(1 − p_2)`: the chance both have died, assuming the two are
  independent (in reality, couples' lifespans are somewhat linked)

- **Example:** if each spouse has a 30% chance of reaching 95, the chance at
  least one does is **51%**. That's why `planningAge` defaults high (§4.1).

---

## F. Solving equations

### 26. Bisection

> **In one line:** if a function only goes up, halve the interval that must contain the answer until it's small enough.

```
start with lo, hi where f(lo) < target ≤ f(hi)
repeat:  mid = (lo + hi) / 2
         if f(mid) < target then lo = mid else hi = mid
passes = ⌈log₂((hi − lo) / tol)⌉
```

**Where**
- `f`: the function being solved (it must only increase)
- `target`: the value we want `f` to reach
- `lo`, `hi`: the ends of an interval known to contain the answer
- `mid`: the midpoint, tested each pass
- `tol`: the tolerance: how narrow the interval must get (e.g. half a cent)
- `⌈ ⌉`: round up to a whole number
- `log₂`: how many times you can halve a number before it reaches 1

- **From:** the intermediate value theorem: a continuous function that goes
  from below the target to above it crosses it.
- **Bound:** $10M range to half a cent → **31 passes**, always. Slower than
  Newton's method, but it can't diverge, and it's deterministic.

### 27. The tax gross-up

> **In one line:** find the withdrawal `W` whose after-tax cash just covers the need.

```
g(W) = W − (T(W) − T(0))
solve g(W) = need
g′(W) = 1 − T′(W) > 0
```

**Where**
- `W`: the total withdrawn from accounts this year (before tax)
- `T(W)`: the year's total tax if `W` is withdrawn
- `T(0)`: the tax with no withdrawal (on other income alone)
- `T(W) − T(0)`: the extra tax caused by the withdrawal
- `g(W)`: the cash the withdrawal adds after its own tax
- `need`: spending plus fixed outflows, minus income, RMDs and rungs
- `T′(W)`: the marginal tax rate on one more withdrawn dollar
- `g′(W)`: how much extra cash one more withdrawn dollar gives; positive
  means `g` only goes up, so card 26 applies

- **Example (illustrative brackets, traditional IRA only):** need $30,000
  after tax → bisection finds **W = $35,000.00** in 28 passes. By hand: in the
  20% bracket, `W − (2,000 + 0.2(W − 20,000)) = 30,000` → `0.8W = 28,000`.
- **Why the marginal rate stays below 1:** the worst realistic stack
  (top federal + NIIT + state, or the torpedo of card 18) is around 60%.
  The engine checks `g` is rising at the answer anyway (§5.5).

### 28. Exact solve by walking breakpoints (the test oracle)

> **In one line:** a piecewise-linear function is a straight line between its kinks, so find the right segment and solve a line.

```
for each segment [W_a, W_b]:
  if g(W_a) ≤ need ≤ g(W_b):  W = W_a + (need − g(W_a)) / s
```

**Where**
- **breakpoint**: a value of `W` where the tax rate changes (a bracket edge,
  a taxability threshold)
- `[W_a, W_b]`: one segment between two neighbouring breakpoints
- `s`: the slope of `g` on that segment, `(g(W_b) − g(W_a)) / (W_b − W_a)`
- `g`, `need`: as in card 27

- **Why it exists:** a second, independent algorithm. If bisection and the
  walk ever disagree, one of them is wrong (§10.5).

---

## G. Risk and scenarios

### 29. Arithmetic vs geometric mean (volatility drag)

> **In one line:** with ups and downs, the average yearly return overstates how fast money actually grows.

```
G ≈ A − σ² / 2
```

**Where**
- `A`: the arithmetic mean: the simple average of the yearly returns
- `σ` (sigma): the standard deviation of yearly returns (how much they swing)
- `G`: the geometric mean: the constant rate that gives the same end balance

- **Example:** +50% then −50% averages 0%, but $100 → $150 → **$75**.
  For `A = 7%`, `σ = 18%`: the rule of thumb gives 5.38%; the exact lognormal
  value is 5.52%.
- **Why it matters:** a single-rate projection (§6) should use a *geometric*
  rate. Entering a fund's average return overstates every year.

### 30. Sequence-of-returns risk

> **In one line:** while you withdraw, *when* bad years happen matters, not just how many.

```
no withdrawals:    B_N = B_0 × (1 + r_1)(1 + r_2)…(1 + r_N)
with withdrawals:  B_{k+1} = (B_k − w_k)(1 + r_{k+1})
```

**Where**
- `B_0`, `B_N`: the balance at the start and after `N` years
- `B_k`: the balance at the start of year `k`
- `r_1 … r_N`: the return in each year
- `w_k`: the withdrawal at the start of year `k`

- **From:** the first line is a product, and order doesn't change a product.
  In the second, money withdrawn after a crash isn't there to recover.
- **Example (§7.4):** a fixed $51,552 a year from $1M, with −20% in year 1 and
  4% after, runs out in **year 23**; the same −20% in year 30 hardly matters.

### 31. Random returns from a seed

> **In one line:** a seeded generator makes "random" numbers that are the same every run, keeping Reckon deterministic.

```
seed → u, u₁, u₂ ∈ (0, 1)
z = √(−2 ln u₁) × cos(2π u₂)
return = exp(μ + σ z) − 1
```

**Where**
- **seed**: a starting number; the same seed always gives the same sequence
- `u`, `u₁`, `u₂`: uniform random numbers between 0 and 1 (mulberry32 or
  xoshiro: a few integer operations each)
- `ln`: the natural logarithm; `exp`: its inverse (`e` to a power)
- `z`: a standard normal number (mean 0, standard deviation 1), from the
  Box–Muller transform
- `μ` (mu), `σ`: the mean and standard deviation of the *log* return
- `return`: one year's lognormal return; it can't fall below −100%
- **bootstrap**: instead of a formula, pick past years at random;
  a *block* bootstrap picks runs of consecutive years, keeping streaks

- **Used in:** property tests (§10.4) and the scenario runner (stage 10).

### 32. Percentiles and outcome statistics

> **In one line:** sort the results; the p-th percentile is the value p% of the way up.

**Where**
- `p`: a percentage from 0 to 100
- **10th / 50th / 90th percentile**: a bad case, the middle case (median),
  a good case
- **probability of adjustment**: the share of scenarios where discretionary
  spending must fall by more than X% at some point (§12)

- **Example:** 1,000 scenarios sorted by real legacy: the 100th value is the
  10th percentile.
- Report spending at several percentiles, not one "success rate".

### 33. How precise is a Monte Carlo estimate?

> **In one line:** the error in a simulated probability shrinks with the square root of the number of runs.

```
standard error = √( p(1 − p) / n )
```

**Where**
- `p`: the estimated probability (e.g. 0.9 for 90% of runs succeeding)
- `n`: the number of simulated runs
- **standard error**: about how far the estimate typically is from the true
  value

- **Example:** 90% success from 10,000 runs is ±**0.3%** (one standard
  error). Reporting "90.47%" claims precision that isn't there. Halving the
  error takes 4× the runs.

---

## H. The math of testing

### 34. Invariants

> **In one line:** a property that must hold for *every* input, checked on every output.

**Where**
- **invariant**: a statement true for every valid plan and every year

- **Reckon's invariants:** cards 13–14 hold on every row; every balance
  `≥ 0`; `xReal × I_n = x` (card 4); the recorded tax equals `T(W)` for the
  final `W` (card 27).

### 35. Closed-form identities

> **In one line:** where math gives an exact answer, the engine must match it to the cent.

| Identity | Card |
|---|---|
| Ladder ends at exactly 0 | 8 |
| ABW constant when returns equal `r`; ends at 0 | 9 |
| Loan balance reaches 0 at its term | 11 |
| Withdrawing everything realizes `B − K` of gain | 15 |
| **Traditional = Roth** under a flat tax and one rate: `B(1 + r)ⁿ(1 − t) = B(1 − t)(1 + r)ⁿ` | 1 |

**Where** (the last row)
- `B`: the pre-tax amount: in the traditional account it's taxed on the way
  *out*, `(1 − t)` at the end; for the Roth it's taxed on the way *in*,
  `(1 − t)` at the start
- `r`: the return both accounts earn
- `n`: years invested
- `t`: the flat tax rate, the same at both times

- **Why equal:** multiplication can be done in any order. Example: $100k,
  6%, 20 years, 22% → **$250,156.57** both. Any real difference between them
  comes from `t` being different at the two times, which is the point of the
  comparison.

### 36. Metamorphic relations

> **In one line:** change the input in a known way and check the output changes in that known way.

**Where**
- `k`: a scale factor
- `i`: the inflation rate

- Scale all money and thresholds by `k` → outputs × `k` (card 21).
- Inflation `i` with everything indexed vs inflation 0 → identical `Real`
  outputs (cards 3–4). With an unindexed threshold binding, the `i > 0` run
  must pay *more* tax.
- Reorder arrays, swap people → same results by id.
- More spending → never a larger end balance (monotonicity).

### 37. Floating-point tolerance

> **In one line:** computers store most decimals approximately, so equality checks need a small tolerance.

```
0.1 + 0.2 = 0.30000000000000004
|a − b| ≤ max(0.005, 1e−9 × |a|)
```

**Where**
- `a`, `b`: two amounts that should be equal (e.g. both sides of card 13)
- `|a − b|`: the size of their difference
- `0.005`: half a cent, the absolute tolerance
- `1e−9 × |a|`: a relative tolerance (one billionth), for very large amounts

- **Why not round inside the calculation:** rounding each year adds a bias
  that compounds; rounding only for display doesn't (Reckon's rule).
- **Scale:** a 50-year projection does thousands of additions; doubles carry
  ~16 significant digits, so the error is far below a cent. Ladders "ending"
  at `10⁻¹⁰` is that error.

---

## Traps: the mistakes this math prevents

| Trap | Card |
|---|---|
| Adding rates instead of multiplying (`real ≈ nominal − i`) | 3 |
| Dividing an end-of-year balance by the start-of-year index | 4 |
| Adding nominal dollars across decades | 4 |
| Indexing a threshold that the law fixes (SS taxability, NIIT) | 18, 21 |
| Mixing annuity-due and annuity-immediate | 7, 11 |
| Entering an average return as a growth rate | 29 |
| Different returns per account presented as certain gain | §6.2, 35 |
| Putting a floor under VPW (it can then run out) | 9 |
| Treating IRMAA as an in-year cliff | 20 |
| Reporting Monte Carlo results to more digits than the runs justify | 33 |
| Rounding inside the calculation | 37 |

---

## Symbol index

Symbols reused across cards. A symbol defined only inside one card (like
`P_k` in card 8) is listed under that card.

| Symbol | Meaning | Card |
|---|---|---|
| `r` | yearly rate of return or interest | 1 |
| `n`, `k`, `N` | year counters and the horizon; each card says which | 1, 8, 9 |
| `B` | a balance | 1 |
| `i`, `i_n` | inflation (in year `n`) | 2 |
| `I_n` | price index at the start of year `n` | 2 |
| `v` | `1/(1 + r)`, the one-year discount factor | 5 |
| `d` | `r/(1 + r)`, interest in advance | 7 |
| `ä(r, N)`, `a(r, N)` | annuity-due / annuity-immediate factor | 7 |
| `y` | a yield (ladder or bond) | 8, 12 |
| `P_k` | a payment (ladder rung) in year `k` | 8, 12 |
| `w_k` | a withdrawal in year `k` | 9, 30 |
| `K` | cost basis | 15 |
| `MAGI` | modified adjusted gross income | 19, 20 |
| `PI` | provisional income | 18 |
| `PIA`, FRA | primary insurance amount, full retirement age | 23 |
| `T(W)`, `g(W)` | tax with withdrawal `W`; net cash from it | 27 |
| `A`, `G`, `σ`, `μ` | arithmetic mean, geometric growth, volatility, mean log return | 29, 31 |
| `p` | a probability or percentile | 25, 32, 33 |

Tax thresholds quoted here (SS taxability, NIIT, the senior deduction, RMD
divisors, claiming factors) come from IRS, SSA and statute. Check them against
the current editions (sources in Appendix B of the design) before they go
into code.
