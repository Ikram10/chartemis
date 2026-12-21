# Chartemis: how the agents work together

This file is the source of truth for agent roles, review routing and handovers. Read it before every task.

- **Project rules** (product, non-negotiables, stack, repo layout, commands) live in `CLAUDE.md`. It is named for Claude, but **every agent follows it**.
- **Where things stand:** `docs/00-handoff.md`. **Decisions:** `docs/master-plan.md`. **UI rules:** `docs/design/design-direction.md`.
- **Next.js 16:** read `apps/web/AGENTS.md` before writing Next code.
- If anything here conflicts with an older doc, this file wins on *workflow*; `CLAUDE.md` and the docs above win on *product*.

## 1. Who does what

Follow [the agent workflow](docs/agent-workflow.md) for ticket routing, worktrees and handovers.

| Agent | Role | Model | Branch prefix | Dev port |
|---|---|---|---|---|
| OpenAI Codex | Architecture and planning lead, default backend and R-math owner, independent reviewer | GPT-6.3 Astra by default. GPT-6.2 Sol for small, low-impact edits, docs, copy and `pnpm screens`. | `codex/` | 3002 |
| Google Antigravity | UI and visual design lead, browser QA and independent review | Gemini 4 Neon | `gemini/` | 3000 |
| Claude Code | Independent review, audits, specialist debugging and scoped implementation | Sonnet for routine work, Opus for complex work | `claude/` | 3003 |

**Codex sessions** start with Persistent mode off by default.

**One backend owner at a time.** Codex normally owns migrations, `supabase/**`, RLS, server actions, live loaders, core trading maths, live wiring and `docs/00-handoff.md`. Only the active backend owner edits these areas.

**Active rotation.** All three agents can work concurrently on separately scoped tickets. Claude Code can review, audit, debug and implement separately scoped tickets regardless of other agents’ quota. Taking over interrupted implementation requires Ikram’s assignment under Ownership transfer. Use Sonnet for routine reviews, documentation audits, regression testing and small implementations. Use Opus for architecture reviews, database security, trading maths, complex debugging and takeovers. Follow Ikram’s explicit model choice.

**Ownership transfer.** Before taking over unfinished implementation, record Ikram’s explicit assignment, scope and handover on the issue or PR. Preserve the prior author’s work and branch. Record any backend transfer before the incoming owner edits backend files. A quota reset does not transfer ownership. Follow the [handover steps](docs/agent-workflow.md#hand-over-unfinished-work) when returning work.

**Ikram's recorded approval.** Every agent posts on GitHub as `Ikram10`, so an approval is recognised only by a comment that starts with `APPROVED-BY-IKRAM:` followed by what it approves (agent, role, scope, issue or PR). Agents never write that phrase, and never treat an unmarked `Ikram10` comment as his approval. Approval given in a chat session is copied to GitHub by Ikram or quoted by the agent as "Ikram approved in chat on <date>: <his words>".

**High-collision files** have one writer at a time, named on the issue: `apps/web/src/components/grading/grade-panel.tsx`, `apps/web/src/components/review/week-review.tsx`, `apps/web/src/components/backtest/backtest-lab.tsx`, `apps/web/src/components/dashboard/rule-cost-card.tsx`, `design/screens/` and `docs/00-handoff.md`. Ask before a second PR touches one. Check main and outstanding PRs for reserved migration numbers. Only the active owner writes migration files.

**Independent review.** One independent reviewer normally suffices. Route by who implemented the changes, including work carried over from another branch or session.

| Implementation | Preferred reviewer | Alternative |
|---|---|---|
| Codex | Antigravity | Claude Code |
| Antigravity | Codex | Claude Code |
| Claude Code | Codex | Antigravity |
| Multiple agents | An agent who contributed no implementation to the reviewed scope | Keep in draft if none is available |

Keep review sessions read-only. A new session, model or checklist does not make an author independent. Antigravity leads visual review and browser QA. Claude Code can cover functional, accessibility and browser checks when Antigravity is unavailable. Consider a second independent review for sensitive database security, authentication, trading maths or major architecture changes. Keep the PR in draft until independent review is complete. Only Ikram decides whether to merge.

All three agents run locally on Windows at `C:\Dev\Chartemis` and its isolated worktrees. Use local `git` and the `gh` CLI as `Ikram10`, without cloud GitHub OAuth. Never print `.env*` secrets into chat or walkthrough artifacts. Keep credentials out of logs, screenshots, commits, issues and PRs.

Only Ikram merges GitHub PRs and approves and runs each database deployment. Agents must never perform any remote write or DDL by any route (MCP, Supabase CLI, psql, dashboard) on staging (`yokatzhdpnitpztameqq`) or production (`fwlefiaomywovcysbquy`). This includes `execute_sql` writes and `apply_migration`, even after approval. Test locally and give Ikram the reviewed steps.

## 2. The flows

- **Design.** Antigravity normally opens a docs proposal PR. After Ikram approves, build only in `/lab/*` with fixtures. List what the backend owner must wire live. After Ikram approves the preview, the owner implements live wiring on a separate branch.
- **Implementation by Codex or Claude Code.** Require a written ticket from Ikram or an authorised GitHub issue with files, acceptance criteria and tests. Ask about missing scope before building.
- **Logic and data.** The active owner opens a PR. Route independent review through §1. Record staging results before asking Ikram for separate production approval. Flag any schema-before-code dependency before release.


## 3. Branches and PRs

- **Prefixes:** Use the branch prefix in the table in §1. **One owner per branch.** Never commit to another agent's branch.
- **A fix to someone else's branch** goes in as a small PR *into that branch*, with a one-line reason. Ikram merges it.
- **Before every task:** fetch fresh `origin/main` and check the open PRs for work touching the same files. Use an isolated worktree from fresh `origin/main` for new work, the target branch for a correction, or the exact PR head for read-only review. If two PRs would edit the same file, say so in your PR and ask Ikram which goes first.
- **Stacked PRs** are fine. Retarget feature PRs to `main` before they merge. A correction PR merges into the original implementation branch first, then the consolidated PR is checked against `main`.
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
- `.claude/agents/*.md` are Claude's reviewer checklists. Agents can use the checklists that match their assigned work.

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
