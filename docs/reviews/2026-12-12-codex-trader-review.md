# Chartemis commercial trader review

**12 December 2026 · Codex review for Ikram and Claude Code · 77% (C+)**

[Reviewed main revision](https://github.com/Ikram10/chartemis/tree/0dc555e14581698192c14cd7ed2fc9dd9638cc69) · Read-only assessment. Recommendations are for discussion. No implementation or trading-rule changes have been approved through this document.

## 1. Executive trader verdict

I would use Chartemis daily as a discretionary FX trader concerned with execution discipline. I would keep my existing journal and external replay platform for a multi-firm book. The strongest reason to switch is the ability to follow a profitable rule break from the original trade to next week's review.

**The central buying question is “Is my strategy failing, or am I failing to execute it?”** Chartemis has the foundations to investigate that question. I would hesitate to pay for it over TradeZella until I can trust the original risk, the integrity of my grades and the populations behind every comparison.

### Competitive buying criteria

| Benchmark | Where Chartemis could win | Why I would hesitate to switch |
|---|---|---|
| TradeZella | Prop-limit visibility, rule accountability and adherence drift | Import convenience, replay integration and daily workflow maturity |
| Edgewonk | Connecting specific execution decisions to results and next week's focus | Confidence in a mature behavioural review workflow |
| Tradervue | Structured preparation, grading and backtest comparison | Broker coverage and straightforward execution investigation |

These are qualitative buying judgments based on existing competitor knowledge, which may be outdated. No current competitor feature audit was performed. Evidence for the Chartemis assessments follows in sections 3 and 4.

### Scope and interpretation

Phase 1 used only the app routes, components, core package and committed screenshot samples from both themes at 375px and 1440px. The opening 12 lines of the handoff had been visible during an earlier access check. The full review, action plan and scores were frozen before Phase 2. Local uncommitted screenshots were excluded. Some committed captures show older labels or lab data. Where they differ, code carries more weight for behaviour.

This is static evidence. Production persistence, loader behaviour outside scope, broker reconciliation and timed user journeys were not tested. Examples derived from screenshots are illustrative. Hypothetical failures need reproduction.

Phase 2 checked the [handoff](https://github.com/Ikram10/chartemis/blob/0dc555e1/docs/00-handoff.md), [design direction](https://github.com/Ikram10/chartemis/blob/0dc555e1/docs/design/design-direction.md) and [Gemini audit](https://github.com/Ikram10/chartemis/blob/71a37e37/docs/design-audit-gemini.md). The audit was absent from main. Its branch copy matched GitHub. **NEW** means no equivalent finding in those three documents. **ALREADY LOGGED** includes implemented work. **CHALLENGES A DECISION** identifies a choice worth reopening.

Paths below use App/ for apps/web/src/app/(app)/, UI/ for apps/web/src/components/ and Core/ for packages/core/src/. Screenshot links use the reviewed revision.

## 2. Frozen scorecard

| Area | Weight | Grade | Score | Reason |
|---|---:|:---:|---:|---|
| Daily journaling and grading | 25% | B | 81% | Strong Prepare → Grade → Close routine. Outcome bias and rating persistence need attention. See S1–S3, W2. |
| Analytics and edge discovery | 20% | B | 82% | Excellent investigative depth. Thin comparison groups and ambiguous cost language weaken conclusions. See S5, W3. |
| Backtesting and live drift | 20% | C+ | 76% | Rapid replay logging and meaningful uncertainty. External replay and pooled accounts limit diagnosis. See S5, W4. |
| Visual design and craft | 10% | B+ | 85% | Midnight is restrained and Marble reads well for longer reviews. Reports and Grade have competing controls. See V1. |
| Mobile and cross-device | 10% | D+ | 69% | Useful sticky actions. Long grading sequence and local drafts hinder interrupted reviews. See V2, W2. |
| Commercial onboarding and market flexibility | 15% | D | 64% | Useful starters, narrow import coverage and live currency friction. See W5. |
| **Weighted overall** | **100%** | **C+** | **77%** | Weighted mean 76.85%. The 95% threshold means a serious trader would pay for it over TradeZella today. |

**V1 · ALREADY LOGGED · Gemini P1-6 and P1-8.** Keep both themes. The [Marble Dashboard](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-with-trades__marble.png) and [Midnight review](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/review-2026-11-02__midnight.png) establish a strong figure hierarchy. The [Mistakes report](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/reports-tags-mistakes__midnight.png) shows why two navigation levels, category tabs, cards and charts compete for attention. Improve access to evidence before adding more colour or cards.

**V2 · ALREADY LOGGED · Gemini P0-6/P1-9.** At 375px the [Dashboard](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/dashboard-w-375__midnight.png) is 4,190px tall, [Grade](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/grade-w-375__marble.png) 4,242px, [Today](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-day-w-375__marble.png) 3,147px, [Progress](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/progress-w-375__midnight.png) 2,106px and [trade detail](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-trade-19-nov-w-375__marble.png) 2,075px. Scroll length matters most when decisions are required. These dimensions alone do not establish a layout bug.

## 3. Five strengths to preserve

1. **S1 · ALREADY LOGGED — A routine that continues tomorrow.** First-save timing, [Close](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-day-close__marble.png), one reminder carried into [Prepare](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-day__midnight.png), Keep / Stop / Try and last week's watched rule give a reason to return. A journaled no-trade day can extend the streak. UI/today/live-today.tsx:353–360,501–517, UI/review/week-review.tsx:631–683, Core/progress/progress.ts:238–249. Handoff lines 1811–1815 and 1847–1855.
2. **S2 · ALREADY LOGGED — Profitable mistakes remain visible.** The [EUR/USD example](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/grade-19-nov-rule-break__midnight.png) makes +1.95R yet receives a 4/5 rule break with a required reason. Saved rule snapshots preserve the historical context. Discretionary trades sit apart. Core/models/grade.ts, snapshot.ts and process-outcome.ts. Design direction lines 125–126 and 230.
3. **S3 · ALREADY LOGGED — Net risk accounting.** [Add Trade](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/add-trade-filled__midnight.png) shows $1,000 risk, $2,000 gross and $50 costs yielding +1.95R. [Import preview](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/import-preview__marble.png) distinguishes new trades, duplicates, additional closes and initial-stop issues. Core/trade/r.ts, Core/import/ctrader.ts:295–393, UI/entry/app-import.tsx:103–153. Handoff lines 1016–1035.
4. **S4 · ALREADY LOGGED — Personal and firm limits together.** The [prop example](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-today-open-pnl__marble.png) separates 2.3R personal room, 4.1R daily firm room and up to 8.7R maximum-loss room. Another account awaits equity information. UI/dashboard/today-card.tsx, UI/accounts/open-pnl.tsx, Core/accounts/buffers.ts. Handoff lines 1839–1844.
5. **S5 · ALREADY LOGGED — Drift with uncertainty.** [Compare](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-backtest-compare__midnight.png) shows +0.43R backtest versus +0.09R live, with no-early-exit adherence falling from 92% to 67%. Twelve trades each and a −1.73R to +1.05R range leave the −0.34R gap inconclusive. The [What-if report](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/reports-what-if-target-2__midnight.png) adds a useful hypothetical target test. UI/backtest/backtest-lab.tsx:1124–1242, Core/backtest/cohorts.ts. Handoff line 1861.

## 4. Five weaknesses and friction points

### W1. Original risk and prop room can look too certain — Critical

**NEW · Initial stop provenance.** The parser detects inconsistent stops and stops at or past entry. One closing stop still on the loss side can be accepted as given. For a long entered at 1.1000, original stop 1.0980, tightened stop 1.0990 and exit 1.1020, a closing export showing only the tightened stop implies +2R instead of +1R before costs. That can distort expectancy, drawdown, rule cost and drift. Reproduce with a single closing row before treating this as a confirmed production incident.

Core/import/ctrader.ts:309–314, UI/entry/app-import.tsx:217–240, Core/import/payload.ts:71–97. Handoff lines 223–224 cover detectable moves. Gemini P1-10 covers the preview.

**NEW · Compact risk banner.** The detail card handles “up to” estimates and manually entered equity has a timestamp. BannerRoom lacks equivalent qualifications. Verify whether upstream selection can pass estimates or stale inputs. The distinction between 2R remaining and up to 2R based on an old entry matters to a funded trader.

UI/today/banner-room.tsx:14–39, UI/dashboard/today-card.tsx:182–193, UI/accounts/open-pnl.tsx:184–205, App/page.tsx:319–333. Handoff lines 1840–1842.

### W2. Grading can undermine the integrity of the data — Critical

**NEW · Execution stars.** The picker updates local state. The inspected save payload and live provider omit the rating. Verify save, reload, regrade and clearing the rating wherever exposed. This may be transitional work. UI/grading/grade-panel.tsx:440,557–570,862–868,1295–1301 and UI/grading/live-grading-provider.tsx:25–37.

**CHALLENGES A DECISION · Bulk approval.** Gemini P1-8 and handoff lines 1640–1645 favour fast bulk marking. With 16 blank rules and two required tags on the phone example, a tired trader has an incentive to approve everything. Keep bulk marking secondary and prioritise the next unanswered rule. UI/grading/grade-panel.tsx:499–507,757–766,1364–1380.

**NEW · Outcome bias.** Net R and money appear before many grading decisions. Offer an optional results-hidden review, handling outcome-dependent rules separately. UI/grading/grade-panel.tsx:934–958 and V2.

**CHALLENGES A DECISION · Q137.** Browser-local drafts limit desktop-to-phone continuity. UI/grading/live-grading-provider.tsx and UI/today/live-today.tsx:119–177. Handoff line 1135.

### W3. Analytics can overstate the evidence — High

**CHALLENGES A DECISION · Sample thresholds.** Rule cost equals (missed average R − kept average R) × misses. Nineteen kept trades averaging +0.50R and one miss at −1R imply a displayed −1.50R difference. Twenty decisions clear the overall threshold, but the missed group has one observation. Show both counts and qualify by the weaker group. UI/dashboard/rule-cost-card.tsx:26–58, [Models report](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/reports-models__marble.png). Design direction lines 172–173 and handoff line 746.

**ALREADY LOGGED · Elevate Gemini P2-4.** [Market chased](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/reports-tags-mistakes__midnight.png) shows −2.01R comparative cost, −1.06R actual net and a clean baseline near +0.94R. Label all three. A single trade can contribute to several rules. The waterfall accounts for overlap in the remainder, but the breakdown cannot prove causation. Core/analytics/tags.ts:7–8,108–114 and UI/backtest/backtest-lab.tsx:1131–1177.

**CHALLENGES A DECISION · Passing versus perfection.** A permitted non-hard miss can still pass a model and count as “Kept rules”. Progress shows 07:12 against a 07:00 deadline as “Met · late”. Weekly Review shows 5/5 days on plan beside an 85 discipline score and missed model rules. Separate “All rules kept”, “Passed model · 4/5”, “Rule break”, “Daily checks met” and “Journaled days”. Preserve historical scores. Core/models/grade.ts:86–89, Core/models/letter.ts:28–34, Core/models/process-outcome.ts:28–35, Core/progress/progress.ts:63–78. See V1 and V2. Handoff lines 369, 1811 and 1913–1915.

### W4. The comparison populations need tighter controls — High

**CHALLENGES A DECISION · Q196.** Compare explicitly pools active live accounts regardless of header selection. A personal account, challenge and funded account can represent different constraints. Copied executions may exaggerate independent evidence. Check how copies are handled before drawing conclusions. App/backtest/compare/page.tsx:24–52. Handoff line 1613.

**CHALLENGES A DECISION · Q177.** The structural hash ignores wording. Changing a five-minute news exclusion to thirty minutes could preserve a cohort when IDs and structure remain unchanged. Ask whether the edit clarifies wording or changes the trading condition. Preserve snapshots. Core/backtest/hash.ts:1–42. Handoff line 2011.

**NEW · Headline sample.** Total trades drive prominent counts and greying while the range requires R. Show “25 total · 8 with R · 17 excluded” with reasons in that hypothetical case. **ALREADY LOGGED · Q157** separately raises whether adherence should count every graded decision. Keep behavioural evidence distinct from the monetary sample wherever possible. UI/backtest/backtest-lab.tsx:1184–1242, Core/backtest/cohorts.ts:187–208. Handoff line 1991.

**ALREADY LOGGED · External replay.** The [workbench](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/app-shell-backtest-mar__marble.png) supports partial exits, MAE/MFE, chart timezone and grading alongside an external chart. Improve continuity before investing in a native feed. UI/backtest/entry-row.tsx:24–102, UI/backtest/session-form.tsx:262–292. Handoff line 1512.

### W5. Multi-asset onboarding still asks too much — High

**ALREADY LOGGED · Broker coverage.** The inspected import flow accepts cTrader CSV. Account, instrument and session setup precede meaningful use. London/NY FX, US indices/futures and blank starters are already present. Avoid duplicating Gemini P1-7. App/add-trade/page.tsx:30–49, App/import/page.tsx:28–40, UI/entry/app-import.tsx:304–359, UI/dashboard/getting-started.tsx:23–42. Handoff lines 1919–1926.

**CHALLENGES A DECISION · Q115.** A USD-valued instrument on a GBP account can lack R on import or prevent manual pricing. Backtests support fixed session conversion rates. Live valuation needs a verifiable historical conversion path. Core/trade/pip.ts:28–58, Core/trade/entry.ts:10–12,191–194, UI/entry/add-trade.tsx:746–747. Handoff line 918.

**NEW · Contract verification.** A commodity asset class alone cannot verify a particular broker's XAU/USD or oil CFD specification. Let the trader check the cash value of a known movement before importing history. [Instrument settings](https://github.com/Ikram10/chartemis/blob/0dc555e1/design/screens/settings-instruments-w-375__midnight.png), Core/templates/trading.ts:105–145 and Core/settings/types.ts:110–150.

## 5. Prioritised action plan

### Quick wins

Each estimate is under one day if the relevant data is already available. Larger data or persistence changes belong in the next milestone. Finding IDs carry the supporting evidence above.

| Priority | Proposed change | Finding and status |
|---|---|---|
| P0 | Hide the execution picker wherever save and reload cannot preserve it. | W2 · NEW |
| P0 | Label stops taken from closing exports as unconfirmed and point to correction. | W1 · NEW |
| P0 | Carry estimate and freshness information into the banner or use conservative wording. | W1 · NEW |
| P1 | Show kept and missed counts beside every prominent rule cost. | W3 · NEW presentation |
| P1 | Show trades with R over total trades beside comparison expectancy. | W4 · NEW |
| P1 | Distinguish a threshold pass from complete adherence. | W3 · CHALLENGES A DECISION |
| P1 | Promote the next unanswered mobile rule above bulk approval. | W2 · CHALLENGES A DECISION |
| P1 | Put actual net R beside comparative cost and name the baseline. | W3 · ALREADY LOGGED, elevate P2-4 |

### Next milestone and acceptance checks

1. **P0 · NEW · Risk provenance (W1).** Distinguish trader-confirmed, broker-verified original, inferred closing stop and unavailable. Allow correction and inspectable coverage. Reconcile a moved stop, partial close, repeated import and correction without double-counting or silently changing historical grades.
2. **P1 · NEW · Focused weekly review (S1, S2, W2).** Offer up to three examples drawn from actual trades. Choose a profitable rule break, a well-executed loss and a recurring mistake where available. Link screenshots and notes, check last week's chosen focus and end with one trader-selected rule. Leave empty categories empty. Target a useful review under five minutes, including no-trade weeks.
3. **P1 · NEW · Evidence behind analytics (W3).** From each cost figure expose realised net, baseline, sample counts, overlapping mistakes and the exact trades with grades and screenshots. Target two interactions or fewer to inspect the evidence.
4. **P1 · CHALLENGES A DECISION · Comparable cohorts (W4).** Allow account group, instrument, session, dates and meaningful rule versions. Retain all-active as an option. Test one decision copied to three accounts under both one-decision and three-execution views.
5. **P1 · NEW extension to ALREADY LOGGED onboarding (W5).** Choose a platform, confirm currency and timezone, map symbols, verify cash movement, preview net R and grade. Validate generic CSV mapping and MT5 demand before selecting the next integration. Test EUR/USD, US index futures and XAU/USD CFD users. Target a verified first trade under five minutes.
6. **P1 · CHALLENGES A DECISION · Resumable mobile review (V2, W2).** Prioritise pre-session limits and plans, screenshot capture, unresolved decisions and closing exceptions. Offer saved draft recovery with explicit conflict handling. Test a desktop-to-phone interruption without losing a saved assessment.
7. **P2 · NEW · Replay bookmark (W4).** Retain last reviewed market timestamp, symbol, timeframe, optional chart reference, skipped setups, next area to investigate and optional pre-exit decisions. Verify an interrupted study can resume without re-entering the setup.

### What to avoid

- **ALREADY LOGGED · S1/S2.** Avoid profit badges and incentives for more live trades. Preserve no-trade review credit. Handoff line 695.
- **NEW · W3.** Avoid summing overlapping estimated costs into a recoverable-profit headline or generating confident AI prescriptions from weak samples.
- **NEW · V1.** Avoid more universal dashboard cards. **ALREADY LOGGED · Gemini P1-6.** Consolidate report navigation before adding further tabs.
- **ALREADY LOGGED · W4.** Defer a proprietary replay engine while import reliability and external replay continuity remain higher-value priorities.
- **CHALLENGES A DECISION · Gemini P1-2.** Reject the proposal to remove Dashboard Progress. Keep the existing card and use it to reach the day's checks. Handoff line 1890.

## 6. Commercial readiness targets

These are proposed milestones, not revised Phase 1 scores.

| Target | Evidence required |
|---|---|
| **77% today** | Frozen assessment above |
| 84–86% | Original risk and ratings survive reconciliation, risk qualifications remain visible and sample counts are honest |
| 89–91% | Multi-market setup, broader imports, mobile recovery and evidence drill-down work in observed user tests |
| 95%+ | Like-for-like drift, exceptional behavioural review, replay continuity and demonstrated production reliability justify switching |

In addition to the milestone checks, time three straightforward grades with a target under three minutes and end-of-day reflection under one minute. Require an explanation for every material import discrepancy. Confirm that a no-trade week still supports meaningful review.

## Summary

**Chartemis scores 77%.** Preserve its rule-based grading, daily continuity and drift analysis. Verify original stop provenance, execution-rating persistence and risk-banner accuracy first. Then make every behavioural claim traceable to the underlying trades.
