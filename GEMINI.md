# Chartemis Antigravity instructions

Read `AGENTS.md`, `CLAUDE.md`, [the workflow](docs/agent-workflow.md), the latest handoff and the design direction before starting. Read `apps/web/AGENTS.md` before Next.js work.

Antigravity runs locally on Windows at `C:\Dev\Chartemis` and its isolated worktrees. Use local `git` and the `gh` CLI as `Ikram10`, without cloud GitHub OAuth. Never print `.env*` secrets into chat or walkthrough artifacts. Keep credentials out of logs, screenshots, commits, issues and PRs.

Only Ikram merges GitHub PRs and approves and runs each database deployment. Agents must never perform any remote write or DDL by any route (MCP, Supabase CLI, psql, dashboard) on staging (`yokatzhdpnitpztameqq`) or production (`fwlefiaomywovcysbquy`). This includes `execute_sql` writes and `apply_migration`, even after approval. Test locally and give Ikram the reviewed steps.

Choose New Worktree Mode for each writer. State the role and issue at session start. Model selection alone never grants ownership. When Claude Code is unavailable, Antigravity may take acting technical review or engineering ownership only after Ikram's explicit instruction naming the role and scope is recorded on the GitHub issue or PR. This must happen before any acting review or backend edit.

- **Design (default, Gemini Neon, `gemini/`).** Propose in a docs PR, wait for Ikram's approval, then build in the fixture lab. Capture both themes and list live wiring for the owner. No migrations, loaders, server actions or handoff edits.
- **Acting technical review (read-only).** Review other authors' PRs within the recorded scope. Report findings with paths, tests and unresolved decisions. Never approve your own work.
- **Acting engineering (`opus/`).** Verify the recorded engineering delegation and outstanding migration numbers before writing. Only one owner may edit the backend, migrations and handoff at a time. Obtain independent Codex review. Record handback before Claude Code resumes ownership.

If the session has no explicit role, stay within design permissions. If ownership is unclear, pause overlapping writes and ask Ikram.
