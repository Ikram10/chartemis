# Phase 6 — Backtest ledger

**Plan approved by Ikram on 1 Dec 2026** (plan mode), with Q177, Q178 and Q180–Q182 decided as their defaults (Q179 waits on the FX Replay header) and three guardrails added. The docs-sync audit (2 Dec) added guardrails 4–6 and Q183 to close gaps in that plan. **Spec approved by Ikram on 2 Dec 2026** on PR #74, guardrails 4–6 and Q183 included. This spec is the written form of that plan, for his approval in the spec PR. Sub-phases 6A–6C, stacked; each ends with Ikram's approval on its preview.

**Code gate (Ikram, 1 Dec 2026):** no Phase 6 code until PRs #68–#73 are merged into `main` and migration 0026 is on prod. The spec branch `phase-6-spec` sits on the #73 head (`phase-5f-ii-tools-live`) so its handoff edits don't conflict; retarget it to `main` once the stack is merged.

## Context
Phases 1–5 are built. Backtest accounts already exist (type category `backtest`, 0017). Their trades are saved, imported and graded like any other trade (`trade_type = 'live'` on a backtest account). Every analytics screen leaves them out: the Dashboard and Reports (Q125), Today and Progress (Q145), insights. *(Since V1.2 P0-1, Ikram 6 Dec 2026: the header's account selection holds live accounts only, so backtest trades show only under Backtesting; a backtest trade's page is reached from its session, and a written backtest trade note stays under All notes. Before that they showed wherever a screen followed the header's selection: the Trades views, the trade page, Notebook trade notes and a model's Trades tab.)*

So "backtest never mixes with live" already holds. Phase 6 adds:
- a fast way to record backtest trades;
- a home for their stats;
- an honest live vs backtest comparison.

**Exit (master-plan §5):** backtest never mixes with live, and the comparison matches a hand calculation.

## Decided (Ikram, 1 Dec 2026)
- **Two ways in, both required:**
  1. a fast, keyboard-first **quick entry and grading** flow, pre-bound to a model and a backtest account. It is for TradingView Bar Replay, which saves no trades after closing;
  2. **CSV import** into a backtest account and session, through the existing import pipeline (cTrader now; FX Replay once its header is known, Q179).
- **Dates:** a backtest trade's `opened_at` / `closed_at` are the **replayed market times**, so sessions, execution windows, time-of-day scatters and hold times stay correct. The study (run) date and the tested market range live on a lightweight **`backtest_sessions`** row, scoped to `model_id` + `account_id`.
- **Cohorts by `rule_hash`:** a deterministic structural hash of each graded trade's immutable rule snapshot. A structural rule edit starts a new cohort.
- **Live vs Backtest comparison:**
  - equity and drawdown curves aligned by trade sequence (#1…#N), not by date;
  - rule-by-rule adherence drift, Δ = Live − Backtest;
  - a configurable per-trade friction (slippage) offset on the backtest cohort.
- **Q177, Q178, Q180–Q182:** decided as the defaults below. Q179 is open.

## Approach
The same pattern as Phase 5: pure core functions feed shared, presentational components through props. The lab runs fixtures through them, and the app runs the server dataset. No new builder where one exists.

**Reused:**

| Need | Existing code |
|---|---|
| Trade maths and save | core `deriveEntry` (`packages/core/src/trade/entry.ts`), `tradePayload` / `tradeProblems` (`trade/save.ts`), `save_trade` (0018) |
| Derived tags | core `sessionAt`, `executionWindowAt` (`time/sessions.ts`) |
| Import | core `import/ctrader.ts` and `import/payload.ts`; `lib/imports/actions.ts` (`previewImportFile`, `importFile`, `undoImport`); `import_trades` (0018, replaced in 0021) |
| Grading | `lib/grading/engine.ts`, `GradePanel` (`components/grading/grade-panel.tsx`) and `GRADE_KEYS` (`components/grading/keys.ts`), `save_review` (0021), core `snapshotOf` (`models/snapshot.ts`) |
| Stats | `lib/reports/figures.ts` (`reportsFigures`), `lib/reports/models.ts` (`modelsReport`), `lib/grading/figures.ts` (`ruleStats`, `disciplineOf`), core `stats/*` with nullable R |
| Comparison | `lib/reports/compare.ts` (`compareSideFigures`); `CumulativeRChart` (`components/charts/cumulative-r-chart.tsx`), `DrawdownChart` (`components/charts/series-charts.tsx`) |
| Data | `lib/analytics/dataset.ts`, which today drops backtest accounts |
| Notebook | the 0024 folders (their kind check has no `backtest` yet) and the 0025 attachments gallery |

### Core: `packages/core/src/backtest/`
- **`ruleHash(snapshot)`** hashes only what can change a score or verdict (**Q184**, Ikram, 2 Dec):
  - model id and pass mark;
  - each graded section (id), and each other group that holds a scored rule (id, not graded: a hard rule there still makes a Rule break, and a model with no sections scores "% of rules followed");
  - each scored rule (Check or Hard rule): id, kind and applies-to.

  **Info rules and Mistakes tags are left out**, so adding a diagnostic prompt or tag never splits an active cohort; an ungraded group with only Info rules is left out too. Turning an Info rule into a Check or Hard rule (or back) counts as a change.

  It is canonical JSON → a short hex digest in pure TypeScript (no Node crypto), so it runs in the browser and in tests. It is computed **on read** from stored snapshots, so existing grades need no backfill. **Rule text is left out (Q177):** a reworded rule keeps its history (Q-D). A scored rule added, archived, moved to another group or changed in kind or scope gives a new hash. So does a changed pass mark or graded flag. **Order is not part of the hash** (groups and rules are sorted by id: reordering changes no score or verdict). It must be computed from the full stored snapshot: one with no pass mark is refused.
- **Discretionary trades (Q186, Ikram, 2 Dec):** left out of every model figure, `rule_hash` cohorts, the drift and `/backtest/compare`. `cohorts` lists them apart, and `/backtest` shows them in their own **"Discretionary"** bucket, so the account's trade count stays visible. Callers leave out missed and sample trades.
- **`cohorts(trades)`** groups by model + `rule_hash`. Each cohort is labelled "Rules as of <first graded date> · N trades". Ungraded trades sit in "Not graded yet" and never join a cohort.
- **`sequenceCurve(trades, frictionR)`** gives the cumulative net R and its drawdown in R by trade number (#1…#N).
  - **Order (guardrail 2):** `opened_at ASC, closed_at ASC, id ASC`, so equal times never reorder #1…#N.
  - The friction is subtracted from each trade with R on the side it is applied to (the backtest side on Compare).
  - A trade with no R is left out of the curve and counted under it ("of N with R").
  - Drawdown = the fall from the curve's highest point, starting at 0 before #1.
- **`adherenceDrift(live, backtest)`** works per rule id:
  - it takes the follow rate on each side over decided results only, as `ruleStats` does;
  - Δ = live − backtest, in percentage points, with n on each side;
  - a rule on one side only shows "—" for the other;
  - a rule no longer in the model is marked so (Q-D);
  - rows are greyed under 10 decided trades on either side and sorted by |Δ|.
- **`quickEntryForm(input, session)`** refuses a close before the open, or a time that doesn't read ("times"), and checks the stop with core `validateStop`. It turns quick-entry prices into a core `EntryForm` (one entry fill, one exit fill), so `deriveEntry` and `tradePayload` work unchanged.
  - **Lots:** the balance × the session's risk % ÷ (stop pips × pip value), rounded down to 0.01 lot, so risk never exceeds the session's risk % (the fixture month's $1,000 cap is not used).
  - **Commission:** the session's cost per lot × lots, on the exit fill (as a cTrader file books it on the close).
  - So R stays after costs (non-negotiable 2), with no lots or fees to type.
  - **Fallback (guardrail 1):** with no balance (or one at or below 0), the trade is sized on a **notional 10,000 balance** at the session's risk %. With no risk % (or 0), it is **1.00 lot**. Lots are never 0: a stop so wide that 0.01 lot is above the risk % uses **0.01 lot** and says so (so here the risk can exceed the risk %, and the trade then grades as a Rule break under Q120 when it is above the cap). **Q185 (Ikram, 2 Dec): it saves, with a warning** in the preview naming the risk % taken; the same warning shows when the 1.00-lot fallback is above your cap (`sizing.riskPct`, `aboveSessionRisk`), and the cost per lot still gives a valid net R after costs. The preview names the fallback in use.
  - **Pip value (Q115):** a trade needs a pip value in the account's currency. On a non-USD backtest account without one, the preview says so and Save is off, as Add trade does.
- **Grading a backtest trade (Q183):** the risk-cap check (Q120, Q141) uses the same balance the trade was sized on: the account's ledger balance, else the notional 10,000. So the risk is always checked and A+ isn't withheld for an unknown balance. Built in 6B by the grading caller (`sizing.balanceUsed`, `reducedRisk: false`), with a test. The −5% drawdown cut (Q59, Q87) is not applied on backtest accounts: the cap is your Risk per trade, or the discretion cap on a discretionary trade.

### Migration 0027 (`backtest_sessions`)
- **`backtest_sessions`:**
  - columns: `user_id`, `account_id` (must be a backtest account), `model_id`, `name`, `studied_on` (date), `range_from` / `range_to` (market dates tested), `symbol` (optional default), `risk_pct` and `commission_per_lot` (the quick-entry cost model), `target_trades` (optional sample goal), `archived_at`, `rev`. No notes column: the session's note lives in the Notebook (below);
  - RLS `user_id = auth.uid()` and select-only grants;
  - writes go through `save_backtest_session` and `set_backtest_session_archived`: security definer, each checks the caller, refusals in core's words (a drift test), as every table since 0012.
- **Guardrail 3:** `save_backtest_session` refuses a `model_id` change once the session has trades or imports. Session rollups then never drift from the trades' `model_id` / `rule_hash` cohorts.
- **Guardrail 4:** it also refuses an `account_id` change once the session has trades, and `save_account` refuses a type change away from backtest on an account that has sessions. *As built:* a trigger on `accounts.account_type_id` and `account_types.is_backtest`, which also refuses switching an account **with trades** between live and backtest either way (db-security audit, 2 Dec; to confirm with Ikram, Q188).
- **`trades.backtest_session_id`** (nullable foreign key, null only on trades saved before 0027):
  - set only on a backtest account's trades;
  - the session's account must equal the trade's account;
  - a trade on a live account can never carry one;
  - **Guardrail 5 (Q181):** a new trade on a backtest account must carry a session. `save_trade` and `import_trades` refuse one without. Add trade and the plain Import screen ask for the session when a backtest account is picked;
  - as built: `save_trade`'s checks run through the shared helpers `trade_owner_problem` and `trade_write` (0018), which 0027 replaces with only these changes; `import_trades` is replaced the same way.
- **Guardrail 6:** a session trade's `model_id` is the session's. Quick entry and an import into a session set it on save, so imported trades don't wait for a model. `save_review` refuses another model on a session trade, and the grading panel's model picker is locked to the session's model.
- **`imports.backtest_session_id`:** an import into a session tags every trade it adds. Undo works as today.
- **Notebook:**
  - `note_folders.kind` gains `backtest`, and `ensure_notebook` adds the built-in "Backtesting" folder once;
  - `notes.backtest_session_id` links a note to a session, one note per session.
- **`supabase/tests/backtest_rls.sql`** covers:
  - isolation, and no direct writes;
  - a session on a live account refused;
  - a trade whose account differs from its session's refused;
  - a model or account change on a session with trades refused, and a type change away from backtest on an account with sessions;
  - a new backtest trade with no session refused (`save_trade`, `import_trades`);
  - a session trade graded on another model refused (`save_review`);
  - archived sessions read only;
  - import into a session, and Undo;
  - the Backtesting folder created once.

  The same rules as the other checks: it rolls back and passes only on `ALL_CHECKS_PASSED`.

### The dataset gets a scope
`lib/analytics/dataset.ts` takes `scope: "live" | "backtest"`:
- the default is live, so every current screen is unchanged;
- `"backtest"` reads only backtest accounts' trades, optionally one session, one model or one cohort.

The two scopes never share one query result, which is how "never mixes" is held in code. A test asserts that no live trade can enter a backtest dataset, and no backtest trade a live one.

## Screens
**Sidebar: Backtesting**, below the divider (as built in 6A; design-direction §2.1 updated in 6B). Routes:
- **`/backtest`:**
  - your sessions: name, model, account, studied on, market range, trades, net R, Discipline, sample-goal progress;
  - New session;
  - headline cards per model cohort (6C);
  - legacy backtest trades with no session grouped under **"No session"** (Q181);
  - discretionary backtest trades in their own **"Discretionary"** bucket (count, net R), never in a model's cohort or figures (Q186).
- **`/backtest/new`:**
  - model and backtest account, with "Add a backtest account" when there is none;
  - name, market range, risk %, cost per lot, optional symbol and sample goal;
  - a risk % above your Risk per trade is allowed, with a non-blocking warning that its trades will grade as a Rule break (**Q187**, Ikram, 2 Dec: no cap, so you can test other sizing);
  - prefilled from your last session.
- **`/backtest/[session]`:** the workbench (below), with tabs Trades · Stats, and a **Session note** button (opens the note in Backtesting; not a tab). *6B-i:* the trades list; Stats in 6C.
- **`/backtest/compare`:** Live vs Backtest.

**Backtest accounts elsewhere (Q182):** firm rules don't apply to backtest accounts, so the challenge cards and buffers are hidden for them on the Dashboard and the Today card.

### The workbench (quick entry and grading in one loop)
- **Entry row:**
  - inputs: market date and time, direction (B / S), entry, stop, target, exit;
  - the symbol defaults from the session;
  - each new row starts at the last trade's market date, since replay moves forward;
  - as built in the 6A lab (ux-reviewer, 2 Dec): focus starts in the row (and returns there after each save); one date field, then open and close typed as HH:MM in your time zone, named on the label; B and S set the side anywhere in the row (a radio group, one Tab stop); each problem shows on its own field once it is left or Save is pressed, and Save moves focus to the first one; a target on the loss side, a price more than 5% from entry and a date outside the session's range warn but still save; a close before the open is refused (a trade held past midnight is a 6B question).
- **Live preview:** R after costs, lots (and any fallback in use), and the derived session and execution window.
- **The loop:**
  - **Enter** saves the trade into the session and opens the grading panel for it (inline in the plan; on its own page as built in 6B-ii; a drawer on the session page since V1.2 P1 PR B), with the 3R-iii keys: the Met → Missed → N/A cycle, tags and emotion;
  - **Enter** again saves the grade and returns focus to a fresh entry row;
  - **Esc** skips grading, and the trade waits in the session's "to grade" count. *(Reversed 7 Dec 2026, Q191: **Shift+Enter** saves to grade later; Esc clears the row. See `docs/phases/v1-2.md` P2.)*
  - *(Reversed 7 Dec 2026, V1.2 P1 PR B: grading now opens in a drawer on the session page; `/backtest/<session>/grade/<id>` stays for links from elsewhere. See `docs/phases/v1-2.md`.)* *As built in 6B-ii (3 Dec):* Enter opens the grading panel on its own page (`/backtest/<session>/grade/<id>`), which returns to the session after Save, with the next row on the same market date. This reuses the 3R-iii panel with its screenshot gallery instead of a second panel under the row. Undo archives the last trade saved with Esc while it is ungraded.
- **Screenshots:** paste at any point (the 4E-ii gallery on the trade).
- **Running strip:** trades, net R after costs, W / BE / L, Discipline and "N of target", greyed under 10 trades.
- **Import CSV:** opens the existing import screen with the session's account preselected and the session attached.

### Stats tab (a session, a model or a cohort)
- The Reports builders on the backtest dataset:
  - net R, expectancy, win %, PF, average win / loss and max drawdown in R;
  - sessions and windows;
  - Day & Time;
  - Models and rules.
- In R only by default, since a backtest balance is notional. Money shows only if you set a balance (6C-i: R only; no balance setting yet).

### Live vs Backtest (`/backtest/compare`)
- **Sides:** pick a model.
  - The backtest side defaults to its **current** `rule_hash` cohort.
  - The live side defaults to live trades graded on the **same** hash, switchable to "All live trades on model" (Q180).
  - Either side can be switched to any cohort.
- **Figures:** side-by-side figures (`compareSideFigures`), with Δ.
- **Curves:** equity and drawdown by trade number, both sides on one R axis. The backtest line is after friction, with the raw line dashed.
- **Friction:** R per trade (Q178), default 0, kept in the URL and never stored on trades.
- **Adherence drift table:** rule, live follow rate, backtest follow rate, Δ in points, n on each side, sorted by |Δ|.
- **Small samples:** a note when either side is under 30 trades: "Small sample: differences may be noise."

## What makes it seamless
1. **One loop:** enter → grade → next. *(6B-ii: grading opens on its own page and returns to the workbench, so the loop changes page twice; reversed in V1.2 P1 PR B: now one page.)*
2. **No lots or fees to type:** the session's risk % and cost per lot size each trade and keep R after costs.
3. **The replay clock carries forward:** each new row starts at the last trade's market date.
4. **A sample goal per session** ("34 of 100"), with figures greyed under 10 and the small-sample note under 30 on Compare.
5. **Reports on backtest for free:** the dataset scope lets the Stats tab reuse every Phase 5 builder.
6. **A Backtesting Notebook folder**, with one note per session for findings and what to change.
7. **The hash is computed on read:** cohorts work on every grade already saved, with no backfill.
8. **Out of scope: "Promote these rules".** A cohort can't edit a model. You edit the model as usual (live edit, Q-D).

## Sub-phases (stacked; each ends with Ikram's approval on its preview)
- **6A — core and lab (Checkpoint A), no migration:**
  - `backtest/` core with tests;
  - lab routes `/lab/backtest`, `/lab/backtest/session` and `/lab/backtest/compare` on a fixture backtest cohort;
  - a new `docs/design/fixtures.md` "Backtest" section, hand calculated: sequence curves, friction, drift, hashes across one rule edit and one rewording.
- **Done in 6A (2 Dec 2026, branch `phase-6a-backtest-core`):**
  - core `backtest/` (`ruleHash`, `cohorts`, `currentCohort`, `sequenceOrder`, `sequenceCurve`, `adherenceDrift`, `quickEntryForm`), 38 tests; rules-auditor findings fixed; Q184–Q187 decided;
  - lab data `apps/web/src/lab/backtest-data.ts` (two SLQ sessions, two rule sets, two live sets) with 12 tests against fixtures.md "Backtest";
  - `/lab/backtest` (the current set as the hero, sessions, earlier sets, discretionary and ungraded trades apart), `/lab/backtest/session` (running strip, keyboard entry row with a live preview, the session's trades with Grade #N), `/lab/backtest/compare` (the expectancy gap as the hero, figures beside the curves from 1600px, drawdown as step areas, rules kept equally folded away, friction kept on a bad value); 2560 captures; Backtesting sits below the sidebar divider;
  - ui-reviewer and ux-reviewer findings fixed. Left as minor: (i) definitions on the figures; the Jan session isn't a link in the lab; the header's account selector shows on Compare (the live side comes from other accounts); no Undo or Keys help on the workbench yet (6B, with grading; done in 6B-ii).
- **6B — sessions and recording live (0027):**
  - sessions and New session;
  - the workbench (quick entry, and grading that returns to the session);
  - import into a session;
  - the Backtesting folder;
  - the session list's figures and the workbench's running strip, read from the session's own trades through core stats (`periodStats`, `disciplineOf`), not the dataset scope; cohort cards wait for 6C;
  - `backtest_rls.sql`, and its line in CLAUDE.md Commands;
  - challenge cards and buffers hidden on backtest accounts (Q182).
- **Done in 6B-i so far (3 Dec 2026, branch `phase-6b-sessions`, stacked on 6A, PR #76; 0027 on staging since 3 Dec, prod untouched):**
  - core `backtest/session.ts` (`sessionPayload`, `sessionProblems`, `sessionRiskWarning` for Q187) with a 43-case drift test against 0027;
  - migration 0027: `backtest_sessions`, `save_backtest_session`, `set_backtest_session_archived`, the session columns on trades, imports and notes, Q181 and guardrails 3–6 on every save path (a trigger on `trades` keeps a session's model and refuses archived sessions), the Backtesting folder; `supabase/tests/backtest_rls.sql` passes on PGlite; db-security-auditor findings fixed;
  - archived sessions take no new trades, imports or edits; their trades can still be graded;
  - `/backtest`, `/backtest/new`, `/backtest/[session]` and `/edit` on the real shell (`lib/backtest/`, figures shared with the lab in `lib/backtest/figures.ts`);
  - Add trade and Import ask for a session on a backtest account and use its model; from a session's page (`?session=`) they start on it;
  - the Notebook's Backtesting folder, one note per session (Session note on the session page; no Move);
  - Q182: challenge cards leave out backtest accounts;
  - grading a session's trade (from `/grade` or its trade page) applies Q183 now: the sized-on balance (else the notional 10,000), no −5% cut, and only the session's model offered (guardrail 6);
  - reviews: server-code and rules findings fixed (the 5,000-trade read with a note, light checks and an idempotent create in `saveSession`, Q182 on the account page too, each account's breakeven in the figures, "—" before any graded trade, no `/backtest` headline until the 6C cohorts, the form's lock counts every trade and import as SQL does). Left: a `save_review` call in `backtest_rls.sql` (the trigger it hits is tested), mocked-client action tests (before outside users), the session note's title doesn't follow a rename;
  - ui and ux reviews: fixed — the session form names its model and account (not ids), Default pair picked from your instruments, blank dates say which day is missing, required fields marked; the session's name is the page title with its actions beside it and a text back link; an Account column (Account, Studied on and W/BE/L fold away below 1280px); costs show their currency; outline buttons (and links styled as buttons, which had lost their border) on `--control-border` app-wide for 3:1; Add trade prefills the session's pair and offers **Apply session costs** (lots × cost per lot on the exit fills, editable); no Missed trade on a backtest account; Grade #N opens the grading panel and returns to the session after Save; the archive confirm closes on Escape and gives focus back; a session note shows its model and market range. Left: no "Trade #N added" message after Add trade (the workbench in 6B-ii replaces it); no lab twin of Edit or the empty states.
  - lab twins `/lab/app-shell/backtest`, `/new`, `/mar` (a session), `/add-trade` and `/lab/app-shell/notebook/session`;
  - 0027 on staging (3 Dec, Ikram's go-ahead): all 11 SQL checks and the 33 allowlist checks pass; types regenerated; the advisor lists 43 signed-in functions; db-security-auditor re-check: no blocker or major, all 14 bodies match (md5). Minors for a later migration: index `imports.backtest_session_id`, a case-insensitive session id check in `trade_owner_problem` / `import_trades`, the guard triggers stay invoker (tables select-only), `service_role` TRUNCATE (Q112 list).
- **Done in 6B-ii (3 Dec 2026, branch `phase-6b-ii-workbench`, stacked on #76, PR #77; no migration; approved by Ikram on the preview, 3 Dec, grading on its own page accepted, reversed 7 Dec in V1.2 P1 PR B):**
  - the session page's **workbench**: the 6A entry row (`components/backtest/entry-row.tsx`) saving through `saveQuickTrade`: the row is rebuilt on the server (`lib/backtest/quick-input.ts`), sized on the account's balance just before the open (`balanceBefore`, the same function grading uses for Q183; else the notional 10,000 or 1.00 lot), costed from the session, on the session's model, then `save_trade` (idempotent on the row's id; a retry is recognised by that id in the session);
  - Enter saves and opens grading on `/backtest/<session>/grade/<id>` (any of your accounts, not just the header's; Save returns to the session); Esc saves to grade later and clears the row on the same market date; Undo archives the last Esc save while it is ungraded; N puts the close on the next day; a time in a skipped clock-change hour is named on the row;
  - a loss-side target is left out (no planned R) so the row saves; the risk note says Rule break only above your cap, decided as grading does (`isOverRiskCap`, Q120, Q185);
  - lab twin: `/lab/app-shell/backtest/mar` (pretend saves; Enter opens `/lab/grade/19-nov`) and a 2560 capture; `e2e/lab-backtest.spec.ts` (keys, problems, next day, Esc and Undo, Enter; axe on six routes in both themes);
  - reviews: server-code (retry by id, Undo only on an ungraded session trade, the grade route refuses another session's trade), rules (D1 loss-side target, D2–D3 risk note, D6 skipped hour, grading one trade reads only its account's ledger) and ui (one gold action, outlined toggles, Enter on Next day saves, keys in the Pair list left to it, the session strip as a `dl`) findings fixed. Left: past 5,000 closed trades or transactions on one account the workbench can't read the balance and says so (sum it in SQL later); no 2200px two-column layout for the session page; the zone label shows its IANA id; the strip's sentence repeats the model; money in the preview isn't masked in privacy (the page has no view-mode switch); Q190–Q192 below.
  - ux review: fixed — Enter keeps the row busy, with its id, until grading opens, so a second Enter or Esc can't save a copy; Enter with no pip value says why; a next-day close is written "Wed 25 Mar"; the status names the Grade column; the lab's Grade #N note. Left (minor): no "Grade next" for trades saved with Esc (find them in the Grade column); the row has no Clear, and Undo doesn't put the typed values back; Next day and Side are tab stops before Entry; problems aren't announced when focus is already on the first; warnings share the problems' ochre; the grade route's button reads "Save & next" though it returns to the session; the lab twin's Enter opens the practice queue, not a session twin.
- **6C — stats and comparison live:**
  - the dataset scope;
  - the Stats tab, and the `/backtest` cohorts;
  - `/backtest/compare`;
  - a test that the live path gives the lab figures on the fixtures.
  - *Plan approved by Ikram (3 Dec 2026):* two stacked PRs, **6C-i** (the scope, the Stats tab, the `/backtest` cohorts; lab twins for Checkpoint A, then the live pages) and **6C-ii** (live Compare, New session creating your backtest account (Q195), the active-rule-set hero (Q193) and the session's rule-set filter (Q194)). No migration.
- **Done in 6C-i so far (3 Dec 2026, branch `phase-6c-stats`, stacked on #77; no migration; for Checkpoint A):**
  - **the dataset scope** (`lib/analytics/dataset-scope.ts`): `loadDataset(pathname, scope)`, live by default (every Phase 5 caller unchanged). Live = the header's selection less backtest accounts (Q125; since V1.2 P0-1 the selection holds live accounts only, and `inScope` stays as a second guard); backtest = every backtest account, whatever the header selects, optionally one session. Each scope has its own cached read, and every row is filtered through `inScope` after the query; tests show no backtest trade enters a live dataset and no live trade a backtest one, whatever is selected;
  - **the Stats builder** (`lib/backtest/stats.ts`, `backtestStats`): a session's trades or a rule set's, in R only, over **rule-following graded trades** (discretionary, Q186, and ungraded counted apart; a trade with no R counted, never 0R): the figure row (`figuresOf`, now on any trade with a grade), the model's rules (`modelsReport`: follow rate, cost, retired rules marked, Q-D), Sessions and Execution windows (your order, then any other label, "No session" / "No window"), and Day & Time (`dayTimeSections`). The March session gives fixtures.md "Backtest" version 2 (+5.13R, 5/1/6, PF 1.86, expectancy +0.43R, deepest fall −2.10R, Discipline 95) and January version 1 (+9.95R, Discipline 97);
  - **rule sets on `/backtest`** (`cohortsView`): the sessions' graded rule-following trades grouped by model and `rule_hash`; the hero is the current set of the model graded most recently ("SLQ · current rules (since 23 Nov 2026)"); every other set (earlier ones, other models' current ones) is a card ("Earlier SLQ rule sets", or "Other rule sets" with several models). This replaces 6B-i's "no headline". Live now, with the Stats links off until the live Stats pages land;
  - **screens** (`components/backtest/backtest-stats.tsx`): a session's **Trades · Stats** tabs; a rule set's Stats page with a rule-set picker (`pickCohort`: the URL's model and hash, else that model's current set, else the hero's); the Reports parts read in R only inside `ROnly` (no money, %, pips or Lots column; privacy kept); the rules card without the model's figures (`ModelRules`); no headline row on the buckets (one hero per screen);
  - **lab twins** `/lab/app-shell/backtest/mar/stats` (and `/jan/stats`), `/lab/app-shell/backtest/stats` (`?model=&cohort=`), and the twin home with View stats; captures at 1440 and 2560; e2e (tabs, R only, rule-set picker; axe in both themes).

**Reviews in each sub-phase:**
- rules-auditor for core and stats;
- db-security-auditor and the staging checks for 0027;
- server-code-reviewer for actions and the dataset;
- ui-reviewer and ux-reviewer after `pnpm screens`;
- docs-sync-auditor at the end.

### 6C-i review fixes (3 Dec 2026)
- **Wording:** a rule set is "latest rules graded" (its model's newest grade), never "current rules": the model may have changed since (Q193).
- **Rule sets in a session:** `backtestStats` counts the rule sets its trades were graded on (`ruleSetOf`); with more than one the note says so (Q194).
- **No R:** `BtFigures.withR`; with none, net R and the deepest fall read "—".
- **Picker order:** models by first grade, newest set first within each.
- **Screen:** the cumulative R curve by trade number beside the hero; a section in one bucket joins an "All trades in one bucket" line; cards two up from 2200px; greyed bars fade their colour with a full-colour outline (shared with Reports); Add trade and Import CSV only on Trades.

### 6C-i live (3 Dec 2026)
- **Checkpoint A approved by Ikram (3 Dec)** on the `phase-6c-stats` preview; Q193 and Q194 stay as built until he answers (closed 4 Dec, see 6C-ii-a).
- **`/backtest/[session]`** is now a `(tabs)` route group: its layout draws the header, actions and Trades · Stats tabs once (as the lab twin); `/backtest/[session]/stats` reads `loadDataset(path, { kind: "backtest", session })`. A session id that isn't a UUID, or isn't yours, is not-found before the dataset is read. Edit and grading keep their own frames.
- **`/backtest/stats`** (`?model=&cohort=`): the rule set picked from `loadBacktest`'s snapshots, its trades from the backtest dataset (every backtest account and session, never a live trade).
- **The input** (`lib/backtest/live-stats.ts`, `live-stats-input.ts`): your models' present rules (Q-D), your sessions and windows in your order, the breakeven band the accounts share (else ±0.1R), each trade's rule set from its full snapshot (`rule_hash`). Tested: the lab session through it equals the approved twin.
- **The home** links every rule set to its Stats (the `statsLinks` switch is gone).
- **Merged and live (4 Dec):** #75–#78 in `main` (`c72306e`); 0027 on prod with every SQL check passing (see the handoff).
- **Caps:** past 20,000 trades in a session (the dataset), or past your newest 5,000 backtest trades (where rule sets are found), the page says what is left out.
- **server-code-reviewer:** no high; fixed: both caps named on both pages. Checked: a closed live trade always has a net (0018), so Stats and the Trades tab count the same trades. Left (low): a bad session id is not-found before the sign-in check (nothing is read); opening a session draws the generic frame before the real one; an unreadable snapshot has no rule set but still counts in the figures.

### Done in 6C-ii-a (4 Dec 2026, branch `phase-6c-ii-compare`; lab only, no migration)
- **Plan approved by Ikram (4 Dec):** two stacked PRs, 6C-ii-a (shared builders and lab, Checkpoint A), then 6C-ii-b (live).
- **Core:** `presentRuleHash(model)`, the hash of a model's present rules (Q193): its active groups and rules as `snapshotOf` stores them. A drift test checks it equals `ruleHash` of a snapshot for every template model and an edited one.
- **Shared Compare builder** (`lib/backtest/compare.ts`, pure): `?model=&cohort=&live=same|all|<hash>&friction=`.
  - The backtest side defaults to the model's **present rules**, else its newest set, and says so. The live side defaults to the same rule set (Q180), or all live trades on the model, or one live rule set.
  - A set has **one name** on both sides and every screen: "Present rules", else "Rules as of <its first backtest grade>".
  - The net R difference figure (beside the expectancy-gap hero) is over the **first N trades each side** (N = the smaller count), so unequal counts don't drive it.
  - Small sample counts trades with R. A stale model, set or live side falls back and says which it shows; a set with no model finds its model by hash.
  - The lab adapter feeds fixtures into it; the approved figures are unchanged.
- **Q193 hero** (`cohortsView`): the hero is the active rule set of the model graded most recently. Earlier sets are counted and listed below, each with Stats and Compare with live. With nothing graded on the present rules, the hero says so, shows no figures, and offers one next step (the newest open session, else New session).
- **Q194 session filter** (`pickCohort` with an href builder): a session's Stats are pooled by default; with more than one rule set, a Rule set picker offers "All rule sets" first, then each set. A filtered set keeps the session's discretionary and ungraded trades counted apart. Lab session `may` (8 trades, 4 on each set), kept out of the approved sessions.
- **Q195 lab state:** `/lab/app-shell/backtest/new?accounts=none` shows the account New session will make ("Backtest · 100,000 USD", in your usual currency, `lib/backtest/auto-account.ts`), named again in the costs label.
- **Lab routes:** `/lab/app-shell/backtest/compare` (and `?wide=2560`, an earlier set with all live trades and friction), `/lab/app-shell/backtest?rules=edited`, `/new?accounts=none`, `/may/stats` (and one set picked). The 6A `/lab/backtest/compare` takes the same URL.
- **Reviews:** rules-auditor (an empty side read 0R, now "—"; the present-rules fallback says so; small sample on trades with R; a filtered session keeps the trades counted apart), ui-reviewer (one colour per side on both charts, live dashed on drawdown; friction named in the hero; drift gaps of 5 points or more marked with an icon; a next step on the empty hero; the picker's focus ring; one button style), ux-reviewer (one stable name per set; the net R difference over matched counts; focus stays on the Session tabs when switching; stale URL values dropped on the next change; friction normalised).
- **Left (minor):** the home sessions table may scroll sideways at 1024–1280; the Stats tab link doesn't keep a picked rule set.

### Done in 6C-ii-b (4 Dec 2026, branch `phase-6c-ii-b-live`, stacked on #79; no migration)
- **Checkpoint A (6C-ii-a) approved by Ikram (4 Dec)** on the PR #79 preview.
- **Live Compare** (`/backtest/compare`, `?model=&cohort=&live=&friction=`): the backtest side from `loadBacktest`, the live side from `lib/backtest/live-compare.ts`, both through the shared `compareView`.
  - The live side: your closed live trades on the models you backtest, graded and not discretionary, on every active live account, whatever the header selects (Q196; archived and backtest accounts left out; the page names the count), newest 5,000, with their full snapshots (`rule_hash` needs the pass mark and applies-to). Each trade keeps its own account's breakeven band.
  - With no graded backtest trade: "Grade a backtest trade first". A failed read says so and never reads as nothing to compare; past either cap, the page says what is left out.
  - The `/backtest` hero and each earlier rule set link "Compare with live".
- **Session Stats filter (Q194):** `/backtest/<session>/stats?model=&cohort=`, pooled by default; a picked set keeps the session's discretionary and ungraded trades counted apart. A set is named from every backtest trade, so it reads the same as on `/backtest`.
- **Q195:** New session with no active backtest account shows the account it will make; `saveSession(…, auto)` checks the form and the model, then finds or makes "Backtest" (100,000 in the usual currency of your active live accounts, no firm rules, breakeven ±0.1R, starting on the session's studied-on day, Q198) through `save_account`, then saves the session on it. A retry or a second tab reuses the account (a name clash re-reads); other refusals are logged. `/backtest` no longer asks for an account first.
- **Reviews:** server-code (no high; fixed: the model checked before any account is made, only a name clash reuses an account, the start date needs no time zone, the live read shared per request) and rules (fixed: the live cap counts graded, rule-following trades only; no empty state on a failed grade read). ui and ux: the live pages use the 6C-ii-a components approved on the lab twins.
- **Left:** no mocked-client action test for `saveSession` (the "before outside users" list); Compare's reads (up to 5 pages plus the grades) aren't cached across requests (Q112 list).

## Questions (Ikram, 1–4 Dec 2026; Q179 and Q188–Q192 open)

| # | Question | Decision |
|---|---|---|
| 177 | Does rewording a rule's text start a new cohort? | **No.** `rule_hash` covers the model id, pass mark, the graded groups and groups holding scored rules (ids, graded flags), and scored rules' ids, kinds and applies-to; not text, order or Mistakes tags (Q184) |
| 178 | Friction unit on Compare? | **R per trade** |
| 179 | FX Replay import? | **Open.** cTrader CSV now; an FX Replay parser is added once Ikram shares its header row (no real rows in the repo). Needed by 6B |
| 180 | Compare's default live side? | **Live trades graded on the matching `rule_hash`**, switchable to "All live trades on model" |
| 181 | Must a new backtest trade belong to a session? | **Yes.** Enforced on every path, Add trade and plain Import included (guardrail 5). Trades saved before 0027 group under "No session" |
| 182 | Do firm rules apply to backtest accounts? | **No.** Challenge cards and buffers are hidden on backtest accounts |
| 183 | How is a backtest trade's risk checked when grading? | The balance it was sized on (ledger, else notional 10,000); no −5% drawdown cut on backtest accounts |
| 184 | Do Info rules and Mistakes tags count in `rule_hash`? | **No** (Ikram, 2 Dec). Only scored rules (Check, Hard rule) and graded sections. An ungraded group holding a scored rule still counts, since a hard rule can make a Rule break |
| 185 | Quick entry above the session's risk (0.01 lot minimum, or the 1.00-lot fallback)? | **Save with a warning** (Ikram, 2 Dec); the grade decides the verdict |
| 186 | Discretionary backtest trades? | **Shown apart** (Ikram, 2 Dec): a "Discretionary" bucket on `/backtest`, out of model figures, cohorts and Compare |
| 187 | Cap a session's risk % at your Risk per trade? | **No** (Ikram, 2 Dec); a non-blocking warning when above it |
| 188 | Refuse switching an account with trades between live and backtest (either way)? | **Open** (built as yes in 0027, from the db-security audit) |
| 189 | A cTrader position is matched by account and Position ID, so a file whose position is already in another session is refused. Do cTrader backtest exports restart Position IDs? If so, match per session | **Open**: check one real export's ids (needed by 6B-ii) |
| 190 | A backtest trade is sized on the account's ledger in **market** time (every session's trades on that account, plus payouts and resets), and grading recomputes that balance when it grades. A trade added earlier in market time (another session replaying an earlier period, an import, an Undo) between saving and grading changes it, so Q183's "the balance it was sized on" holds only if nothing earlier changed. Size each session on its own running balance (base + that session's earlier trades), and store the balance used on the trade (a migration after 0027)? | **Open** (built: the whole account's ledger, recomputed when graded) |
| 192 | A session trade saved with Enter (or graded) can't be removed: Undo covers only the last Esc save while ungraded, and no screen archives a trade yet. Add Remove to the session's trade list (archive, with a confirm), now or in 6C? | **Closed 7 Dec 2026 (Ikram): Remove in each trade's ⋯ menu, with a confirm and Undo (V1.2 P2)** |
| 191 | Esc saves the row to grade later (as the spec says), while Esc cancels everywhere else in the app. Keep Esc, or move "save, grade later" to Shift+Enter and let Esc clear the row? | **Closed 7 Dec 2026 (Ikram): Shift+Enter saves for later; Esc clears the row (a typed one asks first) (V1.2 P2)** |
| 193 | The `/backtest` hero is the rule set of the model's newest grade ("latest rules graded"); after a model edit with nothing graded on the new rules it is still the older set. Keep it, or show "No trades graded on your present rules yet"? | **The active rule set** (Ikram, 4 Dec): the hero is the `rule_hash` of the model's present rules, so headline figures reflect the rules you trade now; older sets are counted and linked; with nothing graded on them yet it says so. Built in 6C-ii |
| 194 | A session graded across a model edit: keep its Stats pooled with "graded on N rule sets", or split it by rule set? | **Pooled by default** (Ikram, 4 Dec), with a rule-set filter on the Stats tab when the session holds more than one. Built in 6C-ii |
| 195 | Why must you add a backtest account before backtesting? | **New session creates it for you** (Ikram, 3 Dec): with no backtest account, New session makes one ("Backtest", 100,000 in your usual currency, editable later). The account stays: it is what keeps backtest trades out of live figures (Q125, Q145) and gives sizing a balance, a currency and a breakeven band. Built in 6C-ii |
| 196 | Compare's live side reads every non-backtest account, archived ones too, and ignores the header's account selection. Keep, or follow the header selection like the Dashboard and Reports? | Closed 4 Dec: every **active** live account, whatever the header selects; the count is named on the page |
| 197 | Discretionary live trades are left out of Compare and its drift (Q140, Q186). Give them their own line on Compare? | Closed 4 Dec: left out entirely, no own line |
| 198 | The account New session makes (Q195) starts on the session's studied-on day. Keep, or the day you save? | Closed 4 Dec: the studied-on day; replayed trades before it never warn |

## Guardrails (Ikram, 1 Dec 2026)
1. **`quickEntryForm`:** a deterministic fallback when the balance or `risk_pct` is unset or zero: a notional 10,000 balance at the risk %, or 1.00 lot with no risk %. The cost per lot still gives a valid net R after costs, and lots never become 0.
2. **`sequenceCurve`:** sorted by `opened_at ASC, closed_at ASC, id ASC`, so equal times never reorder #1…#N.
3. **`save_backtest_session` (0027):** refuses a `model_id` change once the session has trades or imports, so session rollups never drift from the trades' `model_id` / `rule_hash` cohorts.

Added by the docs-sync audit (2 Dec 2026), approved by Ikram the same day:

4. **Account lock:** no `account_id` change on a session with trades or imports. *As built:* a trigger keeps an account with trades or sessions on its live or backtest side, in both directions (Q188).
5. **Session required (Q181):** every new trade on a backtest account carries a session, on every save path.
6. **Session model:** a session trade's model is the session's, at save and at grading.

Added after the backtest audit (V1.2 P0-1, Ikram 6 Dec 2026):

7. **Live screens never read backtest trades:** the header's account selection is built from live accounts only (`loadSelection`, `liveAccountsOf`), so Trades, Models, the grading queue and count, the Notebook's Trade Notes and Export CSV never hold a backtest trade; a backtest trade's Older / Newer stay in its session. A guard test (`lib/trades/live-gate.test.ts`) lists every file that reads trades, grades or fills with its reason.

## Verification
- **Core:** `pnpm test`:
  - the hash is stable across key order and rewording, and changes on a structural edit;
  - drift, friction and the sequence order on hand-calculated fixtures;
  - the sizing fallback.
- **Database:** `backtest_rls.sql` gives `ALL_CHECKS_PASSED` on PGlite, then on staging, with the other checks and the 33 allowlist checks still passing.
- **Screens:**
  - e2e for the workbench keyboard loop (enter → grade → next, Esc to skip; 6B-ii: on the lab twin, nothing saved) and for Compare (friction in the URL, cohort switch);
  - axe in both themes.
- **Separation:** a test that live and backtest datasets never share a trade.
