# Design proposal: resume an interrupted replay (`#181` · Wave 5 N06)

15 Dec 2026 · Owner: Ikram · Author: Claude Code (`claude/n05-n06-proposal`), now owner of #181 in place of Neon (Option B, Ikram 15 Dec 2026) · Status: **Proposal, awaiting Ikram's decisions R1–R5**

Related: [Issue #181](https://github.com/Ikram10/chartemis/issues/181) · [Trader review W4](../reviews/2026-12-12-codex-trader-review.md) (P2 item 7: "Verify an interrupted study can resume without re-entering the setup") · the workbench: `components/backtest/entry-row.tsx`, `session-form.tsx`, `workbench.tsx`.

## 0. Goal

When you stop a replay on TradingView (or any external chart), Chartemis keeps where you were, so the next sitting starts there: the market time and chart zone, symbol, timeframe, an optional chart link, setups you skipped, what to look at next, and, if a trade was open on the chart, what you planned to do with it. Resuming never saves a trade.

Out of scope: a native replay chart (deferred, review §"Defer a proprietary replay engine"); FX Replay import (Q179).

## 1. What carries over today

- The row's market date carries on from the last row saved **in this tab only** (`entry-row.tsx`, `persist.dateKey` in session storage), and the last entry per symbol completes short prices. A new tab, another device or a closed browser starts on the session's first day.
- The chart zone is on the session (0032). There is no timeframe, chart link, note of skipped setups or open-trade plan anywhere; the session note in the Notebook is free text.

## 2. Proposed design

### The bookmark strip
One quiet line at the top of the session's Trades tab, above the entry row:

```text
Resume  Tue 14 Mar 2023 · 10:35 New York · EUR/USD · M5    [Resume]  [Edit]   Saved 2 days ago
Next: London sweep of Asia low into 1.0720 · Skipped 2 · Open trade: long 1.0688, exit at 1.0740 or 15:00
```

- **Resume** fills the entry row's date, open time and symbol from the bookmark and focuses Entry. It saves nothing and can't create a trade; Save works as now.
- **Edit** opens a small form in place (a popover below `md` is a bottom sheet): market date and time (in the session's chart zone, named beside it), symbol (the session's instruments), timeframe (M1, M5, M15, M30, H1, H4, D1, or typed, up to 8 characters), chart link (optional, `https://` only, opened in a new tab with `rel="noopener noreferrer"`), skipped setups (up to 10 one-line notes, each ≤ 140 characters, with a market time), next focus (one line ≤ 280), and an open-trade plan (optional: side, entry, and a one-line plan ≤ 280).
- **Save bookmark** is explicit (R3). After each trade saved on the row, the strip offers "Move bookmark to 10:35" (the trade's close), one click, never automatic.
- **A blank session** shows "No bookmark yet · Add one when you stop" with Edit; nothing else.
- **An archived session** shows the bookmark as text, with no Resume or Edit.

### Isolation
A bookmark belongs to one session and is read and written only through it: never a live screen, never another session, never a figure. Skipped setups are notes, not missed trades, so they never enter Stats or Compare (R2).

## 3. Storage (R1)

**Recommended: on the server**, so a study resumes on another device (migration **0040**):
- table `backtest_bookmarks`: `session_id` (primary key, references `backtest_sessions` on delete cascade), `user_id` (RLS `user_id = auth.uid()`, select only), `body jsonb` (the fields above, ≤ 16 KB, a table check), `rev`, `updated_at`;
- `save_session_bookmark(p_session uuid, p_rev int, p_body jsonb)`: definer, `search_path=''`, signed-in only; refuses a session that isn't yours, an archived session, a stale rev ("Changed elsewhere"), a symbol not among your instruments, a chart link that isn't `https://`, and over-long fields, each in core's words (`packages/core/src/backtest/bookmark.ts`);
- `supabase/tests/backtest_rls.sql` gains: second-user isolation, no direct writes, archived refusal, stale rev, cascade on session delete.

It doesn't touch `backtest_sessions` itself, so a bookmark save never bumps the session's rev or collides with Edit session. **Alternative:** this browser only (local storage per session): no migration, but no resume on another device.

## 4. Decisions for Ikram

| # | Question | Options | Recommended |
|---|---|---|---|
| **R1** | Where is the bookmark kept? | **A** on the server (0040, staging first) · **B** this browser only | **A**: an interrupted study is most often resumed on another day, often on another machine |
| **R2** | Skipped setups: notes, or missed trades on the session? | **A** notes on the bookmark · **B** logged as missed trades | **A**: missed trades would change Stats; notes don't |
| **R3** | Does the bookmark move by itself after each saved trade? | **A** offer "Move bookmark", one click · **B** move automatically | **A**: you may log trades out of market order |
| **R4** | Timeframe: a fixed list or free text? | **A** the list, plus typed · **B** free text | **A** |
| **R5** | One bookmark per session, or several? | **A** one · **B** a history | **A**, with "Saved N days ago" |

## 5. Build plan (after approval)

**Lab (Checkpoint A), fixture sessions:**
- core `packages/core/src/backtest/bookmark.ts` (payload, problems, `resumeRow`) and `bookmark.test.ts`
- `apps/web/src/components/backtest/bookmark-strip.tsx`, `bookmark-form.tsx`
- `components/backtest/entry-row.tsx` (accept a resume: date, time, symbol; focus Entry), `workbench.tsx` (place the strip), `backtest-lab.tsx` (lab state), `lab/routes.ts` (`/lab/app-shell/backtest/mar?bookmark=set`, `?bookmark=none`, an archived session), `e2e/lab-backtest.spec.ts`

**Live (separate PR, then 0040 on staging on Ikram's go-ahead):** `supabase/migrations/0040_backtest_bookmarks.sql`, `supabase/tests/backtest_rls.sql`, `lib/backtest/bookmark-actions.ts` (`saveBookmark`), the session page's read, `lib/supabase/database.types.ts` (hand-written, then checked against `pnpm db:types` once 0040 is on staging), `docs/master-plan.md` §4 (the table), `docs/00-handoff.md`, `lib/trades/live-gate.test.ts` if it reads trades (it shouldn't). The PR names 0040 as reserved, after checking main and open PRs for the number (AGENTS.md §1).

## 6. Verification

- Unit: payload problems; `resumeRow` across a date boundary and across zones (a bookmark at 23:30 New York resumes on the right market day in a London-zone session); DST weeks.
- Resume twice, then Save once: exactly one trade (e2e). Resume never calls the save path (unit, with a mocked persist).
- A blank session; an archived session (read only); a session whose instrument was archived (the bookmark's symbol is named, Resume asks for another).
- SQL (0040): `backtest_rls.sql` passes on PGlite, then `db-security-auditor`; on staging only on Ikram's go-ahead.
- `pnpm screens` then `ui-reviewer` and `ux-reviewer`; Midnight and Marble at 375px and 1440px. `server-code-reviewer` on the live PR. Independent review: Codex, or review-only Opus.
