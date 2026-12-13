# Chartemis agent workflow

[AGENTS.md](../AGENTS.md) governs ownership. [CLAUDE.md](../CLAUDE.md) lists project checks. The [trader review](reviews/2026-12-12-codex-trader-review.md) supplies the acceptance goals.

Antigravity runs locally on Windows at `C:\Dev\Chartemis` and its isolated worktrees. Use local `git` and the `gh` CLI as `Ikram10`, without cloud GitHub OAuth. Never print `.env*` secrets into chat or walkthrough artifacts. Keep credentials out of logs, screenshots, commits, issues and PRs.

Only Ikram merges GitHub PRs and approves and runs each database deployment. Agents must never perform any remote write or DDL by any route (MCP, Supabase CLI, psql, dashboard) on staging (`yokatzhdpnitpztameqq`) or production (`fwlefiaomywovcysbquy`). This includes `execute_sql` writes and `apply_migration`, even after approval. Test locally and give Ikram the reviewed steps.

## Start a task

1. Check the newest handoff sections, open issues and PRs. Verify the local account with `gh api user --jq .login`. Claim one issue in GitHub with role, intended files, base SHA, branch and dependencies. Labels route work. A label alone never authorises a migration or release.
2. Run `git fetch origin main`. Start an isolated worktree from fresh `origin/main`. Use Antigravity New Worktree Mode or Codex Worktree. Verify `git status -sb` and compare `git rev-parse HEAD` with `git rev-parse origin/main` before editing. Leave other agents' branches, changes and servers alone.
3. Use a unique role-prefixed branch per writer. Agree file ownership before parallel work. If PRs overlap, name both and ask Ikram which lands first. Keep screenshot captures scoped in the diff. Use separate development ports, for example 3000 for Neon, 3001 for Opus and 3002 for Codex.
4. Plan multi-file work first. Record missing data needs in the issue. Keep unapproved decisions with Ikram.

## Technical ownership and review

Claude Code is principal architect and default backend owner. When Claude Code is unavailable, Antigravity may take acting technical review or engineering ownership only after Ikram's explicit instruction naming the role and scope is recorded on the GitHub issue or PR. This must happen before any acting review or backend edit. Start separate review-only and engineering conversations. Record the acting owner, reason, active branches, reserved migration numbers, outstanding checks and last verified deployment per environment. Check other open work before reserving a number. If the previous owner is offline, use the latest GitHub state and flag uncertainties to Ikram.

Only the active owner writes migrations, live wiring and the handoff. On return, Opus stops new backend edits and records outstanding work and the transfer to Claude Code. Claude acknowledges before resuming. Keep branch authorship intact. A quota reset alone does not transfer work.

| Author | Review before Ikram merges |
|---|---|
| Codex | Active technical reviewer plus Neon for UI |
| Neon | Codex and active technical reviewer |
| Claude Code or acting Opus | Independent Codex review plus Neon for UI |

Review the changed paths, relevant routes and acceptance tests at checkpoints. Use the applicable specialist checklists in CLAUDE.md. If a reviewer is unavailable, keep the PR in draft until an independent review is available. Ikram alone merges, including fixes into another branch.

## Trader review sequence

| Wave | Codex | Neon | Active backend owner |
|---|---|---|---|
| 1 | [C01](https://github.com/Ikram10/chartemis/issues/170) rule samples and [C02](https://github.com/Ikram10/chartemis/issues/171) usable R | [N01](https://github.com/Ikram10/chartemis/issues/172) weekly review proposal | Check population definitions |
| 2 | [C03](https://github.com/Ikram10/chartemis/issues/173) pass labels | [N02](https://github.com/Ikram10/chartemis/issues/174) results-hidden grading proposal | Review Wave 1 and grading dependencies |
| 3 | [C04](https://github.com/Ikram10/chartemis/issues/175) next rule and [C05](https://github.com/Ikram10/chartemis/issues/176) cost labels | [N01](https://github.com/Ikram10/chartemis/issues/172) approved lab after [C03](https://github.com/Ikram10/chartemis/issues/173)/[C05](https://github.com/Ikram10/chartemis/issues/176) | Review grading and attribution |
| 4 | [C06](https://github.com/Ikram10/chartemis/issues/178) import mapping and contract tests after scope approval | [N03](https://github.com/Ikram10/chartemis/issues/177) onboarding and [N04](https://github.com/Ikram10/chartemis/issues/179) mobile review | Check instrument valuation and integration |
| 5 | Independent acceptance review | [N05](https://github.com/Ikram10/chartemis/issues/180) evidence drill-down, [N06](https://github.com/Ikram10/chartemis/issues/181) replay bookmark and approved [N02](https://github.com/Ikram10/chartemis/issues/174)/[N04](https://github.com/Ikram10/chartemis/issues/179) lab work | [B01](https://github.com/Ikram10/chartemis/issues/182) wire approved previews and coordinate reassessment |

Serialise edits to weekly review ([C03](https://github.com/Ikram10/chartemis/issues/173)/[C05](https://github.com/Ikram10/chartemis/issues/176) before [N01](https://github.com/Ikram10/chartemis/issues/172)), grade panel ([C04](https://github.com/Ikram10/chartemis/issues/175) before [N02](https://github.com/Ikram10/chartemis/issues/174)/[N04](https://github.com/Ikram10/chartemis/issues/179)) and rule costs ([C01](https://github.com/Ikram10/chartemis/issues/170)/[C05](https://github.com/Ikram10/chartemis/issues/176) before [N05](https://github.com/Ikram10/chartemis/issues/180)). Proposals may run in parallel. Split design, lab and live work into distinct PRs. Reference the issue until its final acceptance step.

## Finish

Run the checks in AGENTS.md section 5. Record actual results, omissions and relevant screenshots in the PR. Use `git diff --name-only origin/main...HEAD` for review scope. Link dependencies, list remaining work and add a handoff note. The active owner reconciles merged decisions in the handoff.

For schema work, provide exact migration order, environment, rollback plan, local checks and deployment dependencies. Ikram reviews each environment separately and runs remote deployment and verification. Record verified results separately from Git merge status. Never infer production state from a staging test or a merged PR.
