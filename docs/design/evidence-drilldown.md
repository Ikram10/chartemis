# Design proposal: evidence behind every cost figure (`#180` · Wave 5 N05)

15 Dec 2026 · Owner: Ikram · Author: Claude Code (`claude/n05-n06-proposal`), now owner of #180 in place of Neon (Option B, Ikram 15 Dec 2026) · Status: **Proposal, awaiting Ikram's decisions E1–E4**

Related: [Issue #180](https://github.com/Ikram10/chartemis/issues/180) · [Trader review W3](../reviews/2026-12-12-codex-trader-review.md) (P1 item 3) · built on C01 (#184, kept and missed counts) and C05 (#190, actual net beside the clean baseline) · the weekly review's "Trades to look at" (#193, #198) is the pattern this follows.

## 0. Goal

From any cost figure, show what it's made of in at most two interactions: the realised net, the baseline it's measured against, both sample counts, the other mistakes and missed rules on the same trades, and the trades themselves with their grade and screenshots. **Show no estimate of overlapping costs and no total of them** (review §"Avoid summing overlapping estimated costs").

Out of scope: any migration; backtest Stats (E4); a "recoverable profit" headline; any change to how a cost is computed.

## 1. Where the cost figures are today

| Figure | Where | Computed by | Today's drill-down |
|---|---|---|---|
| Rule cost (top three) | Dashboard Scores card and "Rules costing you most" (`components/dashboard/rule-cost-card.tsx`) | `lib/dashboard/rule-cost.ts` ← `lib/reports/models.ts` ← `lib/grading/figures.ts` `ruleStats` (stored snapshots, non-negotiable 3) | Rule text links to the model page; "See all" links to Reports → Models |
| Rule cost per rule | Reports → Models and rules (`components/reports/models-report.tsx`) | as above | None |
| Mistake cost per tag | Reports → Tags → Mistakes (`components/reports/tag-report.tsx`) | core `tagReport` Mistakes output (`costR`, `cleanAvgR`, `cleanTrades`) | None |
| Mistake cost in a week | Weekly review (`components/review/week-review.tsx`) | the recap | Links to `/trades` filtered by tag (`lib/review/links.ts` `mistakeHref`), live since #198 |

## 2. Proposed design

### Interaction 1: the figure opens an Evidence sheet
Each cost figure (the R amount, not the rule's text, which keeps its link to the model) becomes a button: `aria-haspopup="dialog"`, with its accessible name being the rule or tag plus "evidence". It opens a side sheet from the right (a bottom sheet below `md`), drawn with the same Sheet as the backtest grading drawer:

```text
┌ Evidence · "Entry inside the execution window" (SLQ) ────────────── ✕ ┐
│ Cost  −1.50R   = (missed avg − kept avg) × missed                     │
│                                                                       │
│ Missed   3 trades with R   avg −0.62R   net −1.86R                    │
│ Kept    19 trades with R   avg +0.50R   (the baseline)                │
│ Not counted  2 graded trades with no R (No stop)                      │
│ Low sample: missed has 3 (under 10)                                   │
│                                                                       │
│ Also on these 3 trades (counts only, not added to this cost)          │
│   Market chased · 2    Pre-target exit · 1    "News rule" missed · 1  │
│                                                                       │
│ The trades                                         Open in Trades →   │
│   Thu 19 Nov  EUR/USD short  −1.05R  3/5 ✕  2 screenshots   →        │
│   Mon 9 Nov   EUR/USD long   −0.40R  4/5    no screenshot    →        │
│   …                                                                   │
│ Dates and filters from the header: 1–30 Nov · All live accounts       │
└───────────────────────────────────────────────────────────────────────┘
```

- **Mistake costs** show the same sheet with the baseline named "Clean graded trades: N with R, avg …" (Q154's clean: graded, no Mistakes tag, no rule break, no hard rule missed) and the mistake trades' actual net (C05).
- **Counts** are always both groups, from trades with R, and the low-sample line names the weaker group (C01). Trades with no R are counted apart, never as 0R (non-negotiable 2).
- **Overlap** is counts only: the other Mistakes tags and the other missed rules on these same trades, each with how many of them carry it. No R beside them and no sum (E3).
- **The scope line** repeats the header's dates, filters and accounts, so the sheet says exactly which trades it read.

### Interaction 2: a trade row opens the trade
Each row links to `/trades/<id>?tab=strategy` (the grade and its rule results, `tradeTab` from #198), where the screenshots are one tab away. The screenshot count on the row comes from one count read of `attachments` (ids only, no signed links), as the weekly review does. "Open in Trades →" opens the Trades table with the same trades (a new `rule_missed=<ruleId>` filter for rules, the existing `tag=` for mistakes).

### Keyboard and focus
Enter or Space on the figure opens the sheet with focus on its title. Esc, ✕ or the backdrop closes it and returns focus to the figure. A trade row is one tab stop. Back from the trade page returns to the report with its URL (the sheet's state is in the URL as `evidence=rule:<id>` or `evidence=tag:<id>`, so Back reopens it).

## 3. Data (no migration)

- **Which trades make up a rule cost.** `ruleStats` returns counts and averages per rule, not trade lists, so `lib/evidence/evidence.ts` rebuilds the kept and missed groups from the analytics trades (rule results from each snapshot, trades with R as graded, discretionary left out) and is tested equal to `ruleStats`' figure for every rule on the fixture month (§6). Mistake evidence rebuilds its groups the same way and is tested equal to `tagReport`'s `costR`, `cleanAvgR` and `cleanTrades`.
- **Missed rules per trade** come from each grade's stored snapshot, which the analytics dataset already reads (`lib/analytics/dataset.ts`, `groups:snapshot->groups`). A new `missedRuleIds` field on the app's analytics trade is filled from it on read. Saved grades are never rewritten; a retired or reworded rule keeps its stable id and its last text (Q-D).
- **Discretionary trades** stay out of rule evidence, as the Models report leaves them out (Q140). Mistake evidence follows the Mistakes report it explains, on the header's filters (Discretionary included unless the header's Discretionary filter says otherwise). "Open in Trades" carries the same filters, so the table lists exactly the sheet's trades. (The weekly review's link sets `disc=exclude` because its recap does; it is unchanged.)
- **Live only.** The evidence reads the same live dataset as the figure it explains (guardrail 7); backtest accounts never enter it.
- The trade list and the overlap come from the trades already loaded for the page. Only the screenshot counts are a new read, on open, for at most the listed trades.

## 4. Decisions for Ikram

| # | Question | Options | Recommended |
|---|---|---|---|
| **E1** | Where does the evidence open? | **A** a side sheet over the page (two interactions, keeps your place) · **B** go straight to the Trades table filtered | **A**, with "Open in Trades" inside it. Either way, rules need the new `rule_missed=` filter (built in the lab PR); mistakes use the existing `tag=` |
| **E2** | How many trades does the sheet list? | **A** all of them, newest first, 25 then "Show all" · **B** the five worst by R | **A**: it's evidence, not a highlight |
| **E3** | Overlap: counts only, or their R too? | **A** counts only · **B** counts and each overlap's net R | **A**: R beside overlaps reads as an additive estimate, which the review rules out |
| **E4** | Backtest Stats' rule costs in this slice? | **A** live screens only, backtest later · **B** both now | **A**: backtest Stats has its own rule table; one slice per dataset keeps live and backtest apart |

## 5. Build plan (after approval)

**Lab (Checkpoint A), fixture month:**
- `apps/web/src/lib/evidence/evidence.ts` (pure: a cost's evidence from analytics trades: groups, averages, counts, overlap, rows) and `evidence.test.ts`
- `apps/web/src/components/evidence/evidence-sheet.tsx`, `cost-button.tsx`
- `components/dashboard/rule-cost-card.tsx`, `components/reports/models-report.tsx`, `components/reports/tag-report.tsx` (the figure becomes the button)
- core `analytics/trade.ts` (`missedRuleIds?`), `analytics/filter.ts` (`rulesMissed`), and their tests; `lib/analytics/filter-params.ts` (`rule_missed=`)
- `lab/` fixture wiring, `lab/routes.ts` (`/lab/reports/models?evidence=…`, `/lab/dashboard?evidence=…`), `e2e/lab-evidence.spec.ts`

**Live (separate PR):** `lib/analytics/dataset.ts` (`missedRuleIds` from the snapshot), a read-only `lib/evidence/screenshot-counts.ts`, the Reports and Dashboard pages pass the dataset's trades; `lib/trades/live-gate.test.ts` entry.

## 6. Verification

- Unit (`evidence.test.ts`): overlapping tags on one trade; a rule with one miss (greyed, the weaker group named); no baseline (no kept or no clean trades: "No baseline", no cost); a trade with no R (counted apart); filtered trades (the header's filters narrow the evidence exactly as the figure); the evidence's cost equals the figure's cost on the fixture month, rule by rule and tag by tag.
- e2e: open from the figure, Esc returns focus to it; Back from a trade reopens the sheet; a missing screenshot reads "no screenshot"; Midnight and Marble at 375px and 1440px, no sideways scroll.
- Reviews: `pnpm test` then `rules-auditor` (same figures as the reports); `pnpm screens` then `ui-reviewer` and `ux-reviewer`; `server-code-reviewer` on the live PR. Independent review: Codex, or review-only Opus.
