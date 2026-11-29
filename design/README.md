# Design Docs

## How these docs work

| Kind | Where | What it is |
|---|---|---|
| **Reference docs** | this folder | How the library works now. Always match the code; reading one never requires replaying history |
| **The plan** | [`plan/`](plan/) | The approved design to 1.0 ([checkpoint-1.md](plan/checkpoint-1.md)). Frozen: stage drafts are written from it and cite its sections (`map §5.2`) |
| **Drafts** | [`drafts/`](drafts/) | One stage each: the problem, the design, open decisions, the slice plan, and the changes to the reference docs. Follow the checklist in [architecture.md](architecture.md#adding-a-stage-checklist) |
| **Explainers** | [`explain/`](explain/) | Teaching docs for reviewers and contributors: one per topic, the "follow a dollar" walkthrough, and [math-background.md](explain/math-background.md) |
| **Research** | [`research/`](research/) | Reviews of other tools and papers that informed the plan ([learn-owl.md](research/learn-owl.md)) |
| **[decisions.md](decisions.md)** | this folder | Why each implemented stage (and checkpoint) is the way it is, condensed |

When a stage is implemented, its design is merged into the reference docs,
the draft is condensed into `decisions.md`, and the draft is deleted. Git
keeps the full draft; each entry names its commit. This way the design is
said in one place, and nothing finished sits beside the code drifting from
it. Explainers stay, and are kept true like reference docs.

A draft has a status line:

| Status | Meaning |
|---|---|
| Draft | Under discussion; decisions open |
| Approved | Design agreed; slices not started |
| In progress | Some slices merged; the progress checklist says which |

Reference docs change only once a design is approved, and then slice by
slice, so they always describe what's merged.

## Reference docs

| Doc | Covers | Status |
|---|---|---|
| [projection.md](projection.md) | Core engine: inputs, outputs, the yearly algorithm | Implemented |
| [validation.md](validation.md) | Guard checks on input, and the limits exported for clients | Implemented |
| [architecture.md](architecture.md) | Engine structure: input groups, schedule builders, year steps, the two yearly equations, and the checklist for adding a stage | Implemented (introduced by stage 2) |
| [decisions.md](decisions.md) | Why each implemented stage is the way it is | — |

## Building a stage

Each stage is built in **slices**, so it can be done a piece at a time over
months, and each piece can be understood by a human reviewer before the
next one starts.

### The cycle

| Step | Produces | Gate |
|---|---|---|
| 1. Draft | `drafts/<stage>.md`: the architecture checklist, plus a **slice plan** with a progress checklist | The draft is approved |
| 2. Slices | One pull request per slice (below) | Each slice is reviewed and merged |
| 3. Explainer | `explain/<topic>.md`, written during the slices | Reviewed with the slice that adds each part |
| 4. Close | Reference docs complete; the draft condensed into `decisions.md` and deleted; a tag `v0.N.0` and a CHANGELOG entry | A final review walks the stage's worked example end to end |

The draft's progress checklist is the bookmark: after a pause it says which
slices are merged and which is next.

### Rules for a slice

- **One concept**, and at most about 300–400 lines of `src/` change. A slice
  that needs two explanations is two slices.
- **Tests first, and reviewed first.** Golden cases (from the IRS, SSA or a
  closed-form identity in [math-background.md](explain/math-background.md))
  and invariants are written before the code; the reviewer reads them before
  the implementation.
- **`main` is finished after every slice:** tests and the two equations pass,
  and the reference docs are true for what's merged. Slices merge to `main`,
  not a long-lived stage branch.
- **A breaking change is its own slice**, never mixed with a refactor.
- **A deviation from the plan stops the slice.** Amend the draft, record why,
  then continue.

### The review packet

Every slice's pull request description has:

1. **What and why** in three lines, linking the plan section and the math
   card(s) it uses.
2. **Reading order** for the diff (usually: tests, types, the function, its
   caller).
3. **The worked example:** input, the expected rows, and the `bun run show`
   command that prints them.
4. **Invariants and tests added.**
5. **Not in this slice:** what was deliberately left out.
6. **Questions the reviewer should be able to answer** after reading. The
   review is done when the reviewer can answer them and has predicted the
   worked example's output before running it.

## Roadmap

From [checkpoint 1](plan/checkpoint-1.md#14-revised-roadmap). The library is
pre-1.0 with no outside callers, so a stage may change the API when that
gives a better design. Breaking changes are listed in
[decisions.md](decisions.md) and in the reference doc they affect.

| # | Stage | Doc | Status |
|---|---|---|---|
| 0 | Core projection: compounding, inflation, withdrawals, real vs nominal | [projection.md](projection.md) | Implemented |
| 1 | Input validation | [validation.md](validation.md) | Implemented |
| 2 | Cash flows: contributions and income | [projection.md](projection.md), [decisions.md](decisions.md#stage-2-cash-flows) | Implemented |
| 3 | Household and age: one or two people with birth years, so flows can start or stop at an age | [projection.md](projection.md#household-and-age), [decisions.md](decisions.md#stage-3-household-and-age) | Implemented |
| 4 | **Foundations:** price index, real returns, the ledger and `move`, grouped rows, planning age and `alive`, birth month, rule registry, `FIELDS`, disclosures, property-test helper | [drafts/foundations.md](drafts/foundations.md) | In progress |
| 5 | **Accounts:** account types and owners; market, cash and ladder holdings; contributions by account; withdrawal policies; RMDs. Taxes still 0 | — | Not started |
| 6 | **Federal tax:** ordinary and capital-gains brackets, deductions, Social Security taxability, NIIT; the bisection solve; basis and yield tax; filing status; table data | — | Not started |
| 7 | **Income types:** Social Security (claiming, spousal, survivor), pensions and presets, annuities, wages; the survivor transition | — | Not started |
| 8 | **Expenses, debt, healthcare, state tax:** expense list, debts, one-off events, Medicare and IRMAA, state tax profile | — | Not started |
| 9 | **Spending policies and conversions:** floor and upside, guardrails, Roth conversions, funded ratio, `explain`, `diffResults` | — | Not started |
| 10 | **Scenarios:** return and inflation sequences, asset classes, the scenario runner, outcome distributions | — | Not started |
| 11 | **Policy search** (optional module) | — | Not started |

A second checkpoint follows stage 6, to re-check the plan for stages 7–11
against what accounts and tax taught.

### Open questions across stages

Raised by the Owl review; each is now settled by checkpoint 1.

- **Birth month:** optional `birthMonth` on `Person`, in stage 4 (map §4.1).
  Without it, half-year ages use the conservative reading.
- **Mortality and the survivor year:** `planningAge` per person and `alive`
  on the schedule row, in stage 4 (map §4.1); the survivor transition itself
  in stage 7 (map §8).
- **Varying inflation:** the price index on the schedule in stage 4 (map
  §5.1), so stage 10 only supplies sequences. Market returns become real
  rates for the same reason (map §4.6), and ladders follow the index by
  construction (map §4.3).
- **Spending shape:** an optional `shape: "smile"` on an expense, in stage 8
  (map §4.5). Survivor spending is the expense's `survivor` multiplier.
