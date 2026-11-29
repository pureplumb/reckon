# Slice 4b: the review questions, explained

Answers to the questions in [review-4b.md](review-4b.md). Each starts with the
short answer, then explains it with the worked example's numbers (3%
inflation, starting 2026).

---

## 1. Why are there `years + 1` index values?

**Short answer:** the index measures prices at *moments*, and `N` years have
`N + 1` moments: a start, an end, and every boundary in between.

It's the fencepost problem: 4 sections of fence need 5 posts.

```
 I₁ = 1      I₂ = 1.03     I₃ = 1.0609   I₄ = 1.092727  I₅ = 1.125509
   │  year 1   │   year 2    │   year 3    │   year 4     │
   ●───────────●─────────────●─────────────●──────────────●
 Jan 2026    Jan 2027      Jan 2028      Jan 2029      Jan 2030
 (today)
```

- A **year** is a stretch of time; inflation `i_n` happens *during* it.
- An **index value** is the price level *at* a moment.
- Year `n` runs from `I_n` to `I_{n+1}`. So `priceIndexes` takes 4 rates and
  returns 5 numbers.

The last value, `I₅`, isn't the start of any year in the plan, but the last
row needs it: its end balance is measured at the end of 2029, and
`endBalanceReal` divides by `I₅`. Without it there'd be nothing to divide by.

---

## 2. Why does spending use `start` but `endBalanceReal` use `end`?

**Short answer:** each amount is converted using the price level *at the
moment it exists*. Reckon moves money at the start of a year and measures
balances at the end.

| Amount | When it exists | Index used | Year 3 |
|---|---|---|---|
| Spending, income, contributions | Start of the year | `start = I_n` | 60,000 × 1.0609 = 63,654.00 |
| End balance | End of the year | `end = I_{n+1}` | 489,922.23 ÷ 1.092727 = 448,348.24 real |

**What goes wrong if you mix them up** (math card 4): divide year 4's end
balance of $494,113.26 by its *start* index, 1.092727, and you get $452,184
"in today's dollars". The right answer, dividing by the end index, is
$439,013. The wrong one overstates the real value by about $13,000: one whole
year of inflation never removed.

This is why each row carries `priceIndex: { start, end }` and not one number
(decision F1): the name says which moment you're using, so the mistake is hard
to make.

**The check that proves it:** the test "real balance is flat when the return
equals inflation". With a 3% return, 3% inflation and nothing moving, the
money keeps exactly its buying power, so `endBalanceReal` must stay at the
start balance every year. Dividing by `start` would show a phantom 3% real
gain each year.

---

## 3. Why does stage 1's reference differ in the last digit, and why is that not a bug?

**Short answer:** the two compute the same number by different arithmetic,
and computers round every operation. The difference is about 2 × 10⁻¹⁶ of the
value, the size of one rounding step.

Computers store numbers in binary with about 16 significant digits. Most
decimals, like 1.03, can't be stored exactly, so each multiplication rounds
its result to the nearest storable number.

- **Stage 1's reference** computes `1.03 ** n` in one operation: one rounding.
- **The price index** multiplies `1.03` in, one year at a time: one rounding
  per year.

The results drift apart in the last digit:

| n | Running product | `1.03 ** n` | Difference |
|---|---|---|---|
| 3 | 1.092727 | 1.092727 | 0 |
| 4 | 1.1255088100000001 | 1.12550881 | 2.2 × 10⁻¹⁶ |
| 7 | 1.2298738654248702 | 1.22987386542487 | 2.2 × 10⁻¹⁶ |

On a balance, that showed up as `144774.22822337743` against
`144774.2282233774`: a difference of 3 × 10⁻¹¹ dollars, a few billionths of a
cent.

**Why it's not a bug:** neither number is "the right one" to the last bit;
both are correctly rounded results of the same math. A test that demands bit
equality between two valid algorithms tests the arithmetic, not the plan. So
money is compared within the shared tolerance (decision F8, math card 37):
relative 10⁻⁹, a billionth of the value. That's ten million times looser than
the noise, and still far tighter than a cent on any realistic balance.

**How you'd tell a real bug from noise:** a real bug is never at 10⁻¹⁶ scale.
The off-by-one-year mistake in question 2 is 3% of the value.

---

## 4. Why couldn't TypeScript catch the flows tests passing `0.03` as an index, and what caught it instead?

**Short answer:** an inflation rate and a price index are both `number`, so to
TypeScript they're the same type. The meaning lives in the parameter name,
which the compiler doesn't check. The test's expected values caught it.

Before this slice:

```ts
flowAmount(cf, y, timeline, inflationRate: number, birthYears)
```

After:

```ts
flowAmount(cf, y, timeline, priceIndex: number, birthYears)
```

The old tests called `flowAmount(ss, y, timeline, 0.03)`. That still compiles:
`0.03` is a number. But it now means "prices are 3% of today's", so Social
Security in year 3 came out as 24,000 × 0.03 = **$720** instead of
**$25,461.60**.

**What caught it:** the test's expected value, 25,461.60, which comes from the
worked example in projection.md. TypeScript checks shapes; only tests with
known-right answers check meaning. It's the same lesson as the goldens: a
check that only asks "is this well-formed?" can't tell a right number from a
wrong one.

**Could the compiler catch it?** Yes, with a *branded type*, a number with a
compile-time-only tag:

```ts
type PriceIndex = number & { readonly __brand: "PriceIndex" };
```

Then passing a plain `0.03` would be a compile error. It's not in this slice.
It adds friction to every call and test, and the tests already catch this
kind of mistake. It's worth reconsidering if stage 5 adds more same-type,
different-meaning parameters (a rate, a share, a divisor).

---

## 5. What will stage 10 have to change to support varying inflation?

**Short answer:** almost nothing in the engine. Every builder already
receives a year's index, not a rate, so only the code that turns the input
into yearly rates changes.

| Part | Stage 10 change |
|---|---|
| Input type | `inflation: number` becomes `number \| number[]` (one rate per year) |
| Validation | Each rate checked; the array's length must equal `timeline.years` |
| `inflationByYear` | Returns the array as given, instead of repeating one rate |
| `priceIndexes` | **Nothing.** It already takes a list of yearly rates; the tests already run it on varying ones |
| Spending, flows | **Nothing.** They take `priceIndex.start` |
| `endBalanceReal` | **Nothing.** It divides by `priceIndex.end` |
| Nominal return | Already handled by 4f: `(1 + real)(1 + i_n) − 1` uses each year's own `i_n`, so `economyFor` reads it from the same yearly list |

That's the point of doing this slice now. Before it, varying inflation meant
finding and rewriting every `(1 + i) ** n`: in `growth.ts`, spending, flows,
and `endBalanceReal`, plus every later stage's tax thresholds and indexed
pensions. Now the stages that add those use the index from the start, so
there's nothing to find later.
