# Chartemis: how the agents work together

Claude Code, Antigravity (Neon or Opus) and Codex read this shared rulebook before every task.

- **Project rules** (product, non-negotiables, stack, repo layout, commands) live in `CLAUDE.md`. It is named for Claude, but **every agent follows it**.
- **Where things stand:** `docs/00-handoff.md`. **Decisions:** `docs/master-plan.md`. **UI rules:** `docs/design/design-direction.md`.
- **Next.js 16:** read `apps/web/AGENTS.md` before writing Next code.
- If anything here conflicts with an older doc, this file wins on *workflow*; `CLAUDE.md` and the docs above win on *product*.

## 1. Who does what

Follow [the agent workflow](docs/agent-workflow.md) for ticket routing, worktrees and handback.

| Agent | Model | Branch prefix | Dev port |
|---|---|---|---|
| Antigravity Gemini Neon | Gemini 4 | `gemini/` | 3000 |
| Antigravity Opus | Claude Opus | `opus/` | 3001 |
| Codex | Astra | `codex/` | 3002 |
| Claude Code | Claude | `claude/` | 3003 |

| Role | Scope | Independent review |
|---|---|---|
| Claude Code | Principal architect and normal backend owner. Review milestones and resolve cross-feature decisions. | Codex reviews Claude's changes. |
| Acting technical reviewer/engineer (Antigravity Opus or Codex) | Technical review or backend ownership only within Ikram's recorded delegation below. | An independent reviewer (below) reviews acting engineer changes. Review-only sessions never edit. |
| Antigravity Gemini Neon | Design audits, proposals, shared UI, fixture lab, screenshots, responsive and accessibility polish. No backend or handoff edits. | Codex and the technical reviewer. |
| Codex | Written tickets for reports, filters, import parsers, performance, tests and approved UI work. No migrations, `supabase/**`, handoff edits or unapproved designs, unless Ikram names it acting owner (below). | Technical reviewer plus Neon for UI. |

**One backend owner at a time.** Claude Code normally owns migrations, `supabase/**`, RLS, server actions, live loaders, core trading maths, live wiring and `docs/00-handoff.md`. When Claude Code is unavailable (offline or near its usage limit), Antigravity Opus or Codex may take acting technical review or engineering ownership only after Ikram's explicit instruction naming the agent, role and scope is recorded on the GitHub issue or PR. This must happen before any acting review or backend edit. A quota reset alone never transfers ownership either way. Record handback in GitHub before Claude Code resumes.

**Ikram's recorded approval.** Every agent posts on GitHub as `Ikram10`, so an approval is recognised only by a comment that starts with `APPROVED-BY-IKRAM:` followed by what it approves (agent, role, scope, issue or PR). Agents never write that phrase, and never treat an unmarked `Ikram10` comment as his approval. Approval given in a chat session is copied to GitHub by Ikram or quoted by the agent as "Ikram approved in chat on <date>: <his words>".

**High-collision files** have one writer at a time, named on the issue: `apps/web/src/components/grading/grade-panel.tsx`, `apps/web/src/components/review/week-review.tsx`, `apps/web/src/components/backtest/backtest-lab.tsx`, `apps/web/src/components/dashboard/rule-cost-card.tsx`, `design/screens/` and `docs/00-handoff.md`. Ask before a second PR touches one. Check main and outstanding PRs for reserved migration numbers. Only the active owner writes migration files.

The active owner gives final technical review for other authors. For the owner's own PR, Codex gives independent technical review. **If Codex can't review** (out of quota, or Codex is the author), a separate review-only Antigravity Opus session counts as the independent review; say which on the PR. A session never reviews work from its own branch, and a review-only Opus session never counts as independent on Opus-authored work: then Codex reviews, or Ikram decides. No self-approval. Ikram decides on merge.

Antigravity runs locally on Windows at `C:\Dev\Chartemis` and its isolated worktrees. Use local `git` and the `gh` CLI as `Ikram10`, without cloud GitHub OAuth. Never print `.env*` secrets into chat or walkthrough artifacts. Keep credentials out of logs, screenshots, commits, issues and PRs.

Only Ikram merges GitHub PRs and approves and runs each database deployment. Agents must never perform any remote write or DDL by any route (MCP, Supabase CLI, psql, dashboard) on staging (`yokatzhdpnitpztameqq`) or production (`fwlefiaomywovcysbquy`). This includes `execute_sql` writes and `apply_migration`, even after approval. Test locally and give Ikram the reviewed steps.

## 2. The flows

- **Design.** Neon opens a docs proposal PR. After Ikram approves, build only in `/lab/*` with fixtures. List what the backend owner must wire live. After Ikram approves the preview, the owner implements live wiring on a separate branch.
- **Codex.** Require a written ticket from Ikram or an authorised GitHub issue with files, acceptance criteria and tests. Ask about missing scope before building.
- **Logic and data.** The active owner opens a PR. Codex (or the fallback in §1) reviews it independently. Record staging results before asking Ikram for separate production approval. Flag any schema-before-code dependency before release.


## 3. Branches and PRs

- **Prefixes:** `claude/…`, `gemini/…`, `opus/…`, `codex/…`. **One owner per branch.** Never commit to another agent's branch.
- **A fix to someone else's branch** goes in as a small PR *into that branch*, with a one-line reason. Ikram merges it.
- **Before every task:** fetch and branch from a fresh `origin/main` in an isolated worktree, then check the open PRs for work touching the same files. If two PRs would edit the same file, say so in your PR and ask Ikram which goes first.
- **Stacked PRs** are fine. Retarget each to `main` before it merges.
- **PRs are the handoff.** Every PR description says: what changed, what was checked, what is left, and any question for Ikram.
- **Only Ikram merges.** No agent pushes to `main`.
- No agent applies migrations or runs remote writes/DDL on staging or production; Ikram runs deployments. Never change Supabase/Vercel settings or delete branches without his go-ahead.
- Never commit secrets (`.env*`, keys, credentials).

## 4. The handoff doc

- Every agent **reads** `docs/00-handoff.md` before starting (the newest sections and "Next actions" are enough for a small task).
- **Only the active backend owner writes it**, so it never conflicts between PRs. Other authors put a **"Handoff note"** section in their PR description (what was decided, built, left open); the owner copies it in after the merge.
- The owner moves entries older than about two weeks to `docs/handoff-archive.md`, unchanged, so the handoff stays short.

## 5. Checks before opening a PR

Run what the change touches (commands in `CLAUDE.md`):
- Always: `pnpm typecheck`, `pnpm lint`, `pnpm test`.
- UI: `pnpm build`, the affected `pnpm e2e` specs, `pnpm screens` (both themes; add new lab routes to `apps/web/src/lab/routes.ts`).
- Migrations: the matching `supabase/tests/*_rls.sql` (backend owner locally, Ikram on staging and production).
- On Windows, `controls.test.ts` (calls `grep`) and `backtest-sql.test.ts` (LF line endings) fail locally and pass on Linux CI. Not a reason to change them.
- `.claude/agents/*.md` are Claude's reviewer checklists. Gemini, Codex and the acting technical reviewer can use them for their areas.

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
- **"Rules vs results"**, not "Process vs outcome", with plain labels: Passed model · won, Passed model · lost, Rule break · won, Rule break · lost (approved by Ikram on 13 Dec 2026; stored keys and URL values unchanged).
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
