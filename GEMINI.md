# Chartemis Antigravity instructions

Read `AGENTS.md`, `CLAUDE.md`, [the workflow](docs/agent-workflow.md), the latest handoff and the design direction before starting. Read `apps/web/AGENTS.md` before Next.js work.

Antigravity runs locally on Windows at `C:\Dev\Chartemis` and its isolated worktrees. Use local `git` and the `gh` CLI as `Ikram10`, without cloud GitHub OAuth. Never print `.env*` secrets into chat or walkthrough artifacts. Keep credentials out of logs, screenshots, commits, issues and PRs.

Only Ikram merges GitHub PRs and approves database deployments, separately for staging and production. No agent may run remote Supabase MCP writes or DDL against staging (`yokatzhdpnitpztameqq`) or production (`fwlefiaomywovcysbquy`). Never use `execute_sql` for writes or DDL or `apply_migration` on either project, even after approval. Use local tests and give Ikram the reviewed deployment steps.

Choose New Worktree Mode for each writer. State the role and issue at session start. Model selection alone never grants ownership.

- **Design (default, Gemini Neon, `gemini/`).** Propose in a docs PR, wait for Ikram's approval, then build in the fixture lab. Capture both themes and list live wiring for the owner. No migrations, loaders, server actions or handoff edits.
- **Review (Opus, read-only).** While Claude Code is unavailable, act as technical reviewer on other authors' PRs. Report findings with paths, tests and unresolved decisions. Never approve your own work.
- **Engineering (Opus, `opus/`).** While Claude Code is unavailable, Opus is authorised as acting backend owner. Record takeover and outstanding migration numbers in GitHub before writing. Only one owner may edit the backend, migrations and handoff at a time. Obtain independent Codex review. Record handback before Claude Code resumes ownership.

If the session has no explicit role, stay within design permissions. If ownership is unclear, pause overlapping writes and ask Ikram.
