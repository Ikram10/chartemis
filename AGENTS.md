# Chartemis: how the agents work together

Three AI agents build Chartemis with Ikram. This file is the rulebook they share. Claude Code, Antigravity (Gemini) and Codex all read it before every task.

- **Project rules** (product, non-negotiables, stack, repo layout, commands) live in `CLAUDE.md`. It is named for Claude, but **every agent follows it**.
- **Where things stand:** `docs/00-handoff.md`. **Decisions:** `docs/master-plan.md`. **UI rules:** `docs/design/design-direction.md`.
- **Next.js 16:** read `apps/web/AGENTS.md` before writing Next code.
- If anything here conflicts with an older doc, this file wins on *workflow*; `CLAUDE.md` and the docs above win on *product*.

## 1. Who does what

| Agent | Where it runs | Owns | Does not |
|---|---|---|---|
| **Claude Code** | Cloud, on GitHub | Data and logic: migrations, `supabase/**`, RLS, server actions, data loaders (`apps/web/src/lib/**`), `packages/core` rule and P&L maths, wiring lab screens to live data. **Final review of every PR** before Ikram merges. Keeps `docs/00-handoff.md`. | Lead visual design without a Gemini proposal Ikram approved |
| **Antigravity (Gemini)** | Locally, `C:\Dev\Chartemis` (Windows) | Design: audits, proposals, lab screens (`/lab/*`, fixture data), shared UI components, screenshots, responsive and accessibility polish | Migrations, server actions, live data loaders, `docs/00-handoff.md` |
| **Codex** | Wherever Ikram runs it | Written tickets: a report, a filter, an import parser, a refactor, performance work (e.g. server paging), test coverage. **Second review of Claude's PRs**, so no agent is the only reviewer of its own work | Migrations, `supabase/**`, design changes without an approved proposal, `docs/00-handoff.md` |

**Migrations are Claude's alone.** One writer keeps the numbers from clashing. Next free number: check `supabase/migrations/` on `main` (0036 is reserved for execution stars). If another agent's work needs a column, it says so in its PR under "What Claude needs to wire up".

## 2. The flows

**Design (Gemini, then Claude)**
1. Gemini audits or receives a brief, then opens a **docs PR** with the proposal (`docs/design/…`).
2. Ikram approves the proposal on that PR.
3. Gemini builds it **in the lab only** (`/lab/*`, fixtures, no database). The PR ends with a list headed **"What Claude needs to wire up live"**.
4. Ikram approves the lab preview. Claude builds the migration and live data path on its own branch.

**Tickets (Codex)**
1. A ticket is written first: by Ikram, or by Claude as a GitHub issue. It names the files in scope, what done looks like, and the tests.
2. Codex builds it on its own branch and opens a PR. Claude reviews logic and data; Gemini reviews if it touches the UI.
3. No ticket, no build: a vague ask goes back to Ikram as a question.

**Logic and data (Claude)**
1. Claude builds and opens the PR. Migrations go to **staging only on Ikram's go-ahead**, prod only after his staging test and merge.
2. Codex gives a second review; Claude fixes what it finds before asking Ikram.

## 3. Branches and PRs

- **Prefixes:** `claude/…`, `gemini/…`, `codex/…`. **One owner per branch.** Never commit to another agent's branch.
- **A fix to someone else's branch** goes in as a small PR *into that branch*, with a one-line reason. The owner (or Ikram) merges it.
- **Before every task:** `git checkout main && git pull` (or branch from a fresh `origin/main`), then check the open PRs for work touching the same files. If two PRs would edit the same file, say so in your PR and ask Ikram which goes first.
- **Stacked PRs** are fine. Retarget each to `main` before it merges.
- **PRs are the handoff.** Every PR description says: what changed, what was checked, what is left, and any question for Ikram.
- **Only Ikram merges.** An agent merges only when Ikram says "merge" for that PR. No agent pushes to `main`.
- **Never** commit secrets (`.env*`, keys, credentials). Never apply a migration to prod, change Supabase or Vercel settings, or delete branches without Ikram's go-ahead.

## 4. The handoff doc

- Every agent **reads** `docs/00-handoff.md` before starting (the newest sections and "Next actions" are enough for a small task).
- **Only Claude writes it**, so it never conflicts between PRs. Gemini and Codex put a **"Handoff note"** section in their PR description (what was decided, built, left open); Claude copies it in after the merge.

## 5. Checks before opening a PR

Run what the change touches (commands in `CLAUDE.md`):
- Always: `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- UI: `pnpm build`, the affected `pnpm e2e` specs, `pnpm screens` (both themes; add new lab routes to `apps/web/src/lab/routes.ts`).
- Migrations: the matching `supabase/tests/*_rls.sql` (Claude; Ikram runs them on staging and prod).
- On Windows, `controls.test.ts` (calls `grep`) and `backtest-sql.test.ts` (LF line endings) fail locally and pass on Linux CI. Not a reason to change them.
- `.claude/agents/*.md` are Claude's reviewer checklists. Gemini and Codex can read them as review guides for their own area.

## 6. Standing decisions (don't undo without asking Ikram)

**Trading rules and maths**
- **Never hard-code a user's trading rule, and never invent one in a template.** The app is the source of truth; `docs/trading/*.md` only feed Ikram's templates. If a rule is missing or unclear, stop and ask.
- **R is after commission and swap. Breakeven = ±0.1R.** A trade with no stop has **no R**: it is left out of R figures, never counted as 0R.
- **Saved grades never change.** Each graded trade keeps a snapshot of the rules it was graded on.
- **Backtest never mixes with live.** The header's account selector lists live accounts only; backtest data lives under Backtesting.
- Every table has `user_id` with row-level security (exceptions in `CLAUDE.md`).
- No price data until V2. cTrader auto-import waits until the cTrader Open API app is registered.

**Grading and how grades read**
- **Rules kept** is the objective measure: "4/5" (sections) or "9/10" (rules), a crimson ✕ on a rule break, the **A+ laurel** when every rule is kept. No letter grades.
- **Execution stars** (decided 12 Dec 2026, in progress): the trader's own optional 1–5 rating of execution, never the result. Stars are **moonlight** when filled and a muted outline when empty, **never gold or bronze**: gold and bronze are kept for the A+ laurel.
- **"Rules vs results"**, not "Process vs outcome", with plain labels: Kept rules · won, Kept rules · lost, Broke rules · won, Broke rules · lost (stored keys and URL values unchanged).
- Discretionary trades are shown apart from rule-following trades.

**Design**
- **Quiet UI.** "More vibrant" means sharper data contrast, not more colour or more cards. No coaching sentences.
- **The Dashboard keeps its Progress card** (Ikram, 10 and 11 Dec 2026). An audit must not remove it without asking.
- **Gold only for action, active, focus and achievement.** Brass marks only the hunt line (cumulative R) and the active nav edge. Tokens only, no raw hex.
- **Warnings** are foreground text with an ochre ⚠, never ochre words.
- **Plain labels**, no mythological feature names. Cinzel only in the wordmark; Inter for titles and figures. Mythos is the logo and the A+ laurel, nothing else.
- Keyboard shortcuts work but are **not shown** in the UI (`aria-keyshortcuts` only; listed under `?`).
- The live app shows only built screens: no "Soon".
- Figures show their trade count and are greyed under 10 trades.
- Desktop first, with a working 375px phone floor (no sideways scroll).
- TradeZella is the layout benchmark only: never ship its logos, icons, illustrations or copy.

## 7. Talking to Ikram

- Lead with the result or with what's wrong. Short lines, headings and tables.
- Ask one clear question when a choice is his; recommend an option.
- Say plainly what wasn't checked or didn't pass.
