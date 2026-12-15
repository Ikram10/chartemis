# Chartemis Antigravity instructions

Read `AGENTS.md`, `CLAUDE.md`, [the workflow](docs/agent-workflow.md), the latest handoff and the design direction before starting. Read `apps/web/AGENTS.md` before Next.js work.

The local setup, secrets, database and merge rules, the acting-owner rule and the `APPROVED-BY-IKRAM:` approval phrase are in `AGENTS.md` §1. Neon uses dev port 3000 and Opus 3001.

Choose New Worktree Mode for each writer. State the role and issue at session start. Model selection alone never grants ownership: an acting role needs Ikram's recorded approval (`AGENTS.md` §1).

- **Design (default, Gemini Neon, `gemini/`).** Propose in a docs PR, wait for Ikram's approval, then build in the fixture lab. Capture both themes and list live wiring for the owner. No migrations, loaders, server actions or handoff edits.
- **Acting technical review (read-only).** Review other authors' PRs within the recorded scope, or give the fallback independent review of the owner's PR when Codex can't (`AGENTS.md` §1). Report findings with paths, tests and unresolved decisions. Never approve your own work.
- **Acting engineering (`opus/`).** Verify the recorded engineering delegation and outstanding migration numbers before writing. Only one owner may edit the backend, migrations and handoff at a time. Obtain an independent review (`AGENTS.md` §1). Record handback before Claude Code resumes ownership.

If the session has no explicit role, stay within design permissions. If ownership is unclear, pause overlapping writes and ask Ikram.
