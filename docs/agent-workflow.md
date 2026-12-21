# Chartemis agent workflow

[AGENTS.md](../AGENTS.md) is the source of truth for agent roles, ownership, review routing and handovers. [CLAUDE.md](../CLAUDE.md) lists project checks. The [trader review](reviews/2026-12-12-codex-trader-review.md) supplies the acceptance goals.

## Start a task

1. Check the newest handoff sections, open issues and PRs. Verify the local account with `gh api user --jq .login`. For implementation, claim one issue in GitHub with role, intended files, base SHA, branch and dependencies. Labels route work. A label alone never authorises a migration or release.
2. Run `git fetch origin main`. Use an isolated worktree via the agent’s worktree tools or `git worktree add`. Start new work at fresh `origin/main`. For corrections fetch the target branch and start there. For read-only reviews fetch and check out the PR head detached. Verify `git status -sb` and the intended starting SHA before proceeding. Leave other agents' branches, changes and servers alone.
3. Use a unique role-prefixed branch per writer. Agree file ownership before parallel work. If PRs overlap, name both and ask Ikram which lands first. Keep screenshot captures scoped in the diff. Use your own development port from the table in AGENTS.md §1.
4. Plan multi-file work first. Record missing data needs in the issue. Keep unapproved decisions with Ikram.

## Technical ownership and review

Follow [AGENTS.md §1](../AGENTS.md#1-who-does-what) for ownership, independent review and handovers. Review the changed paths, relevant routes and acceptance tests at checkpoints. Use the applicable specialist checklists in [CLAUDE.md](../CLAUDE.md#working-style).

For a review, record the actual base and head SHAs and identify every implementation contributor, including preserved edits. Choose an uninvolved reviewer using the routing table. For example, Claude Code can review a Codex correction that carries Antigravity’s work. If any reviewer contributes implementation, choose a different uninvolved reviewer. Keep the PR in draft if no eligible reviewer remains.

Use an isolated checkout for checks and captures. Report findings with locations, reproduction steps, checks and gaps. Leave edits to the owner. After a correction merges into its target, verify the combined diff against the final base and recheck CI.

## Hand over unfinished work

1. Record Ikram’s assignment, outgoing and incoming owners, role, scope, branch, base and head on the issue or PR. Identify uncommitted files and preserve their contents and provenance.
2. List completed checks, failures, remaining work, reserved migration numbers and last verified deployments where relevant. Confirm any backend ownership transfer before editing.
3. Continue on the incoming agent’s own branch. Send corrections to the original implementation branch. Never commit to another agent’s branch. Use the same record when returning ownership.

## Trader review sequence

This table preserves the original ticket sequence. Apply the current routing table to remaining work, including any new B01 changes. Completed reviews stand.

| Wave | Codex | Neon | Active backend owner |
|---|---|---|---|
| 1 | [C01](https://github.com/Ikram10/chartemis/issues/170) rule samples and [C02](https://github.com/Ikram10/chartemis/issues/171) usable R | [N01](https://github.com/Ikram10/chartemis/issues/172) weekly review proposal | Check population definitions |
| 2 | [C03](https://github.com/Ikram10/chartemis/issues/173) pass labels | [N02](https://github.com/Ikram10/chartemis/issues/174) results-hidden grading proposal | Review Wave 1 and grading dependencies |
| 3 | [C04](https://github.com/Ikram10/chartemis/issues/175) next rule and [C05](https://github.com/Ikram10/chartemis/issues/176) cost labels | [N01](https://github.com/Ikram10/chartemis/issues/172) approved lab after [C03](https://github.com/Ikram10/chartemis/issues/173)/[C05](https://github.com/Ikram10/chartemis/issues/176) | Review grading and attribution |
| 4 | [C06](https://github.com/Ikram10/chartemis/issues/178) import mapping and contract tests after scope approval | [N03](https://github.com/Ikram10/chartemis/issues/177) onboarding and [N04](https://github.com/Ikram10/chartemis/issues/179) mobile review | Check instrument valuation and integration |
| 5 | Acceptance review only for work Codex did not implement | [N05](https://github.com/Ikram10/chartemis/issues/180) evidence drill-down, [N06](https://github.com/Ikram10/chartemis/issues/181) replay bookmark and approved [N02](https://github.com/Ikram10/chartemis/issues/174)/[N04](https://github.com/Ikram10/chartemis/issues/179) lab work | [B01](https://github.com/Ikram10/chartemis/issues/182) wire approved previews and coordinate reassessment |

Serialise edits to weekly review ([C03](https://github.com/Ikram10/chartemis/issues/173)/[C05](https://github.com/Ikram10/chartemis/issues/176) before [N01](https://github.com/Ikram10/chartemis/issues/172)), grade panel ([C04](https://github.com/Ikram10/chartemis/issues/175) before [N02](https://github.com/Ikram10/chartemis/issues/174)/[N04](https://github.com/Ikram10/chartemis/issues/179)) and rule costs ([C01](https://github.com/Ikram10/chartemis/issues/170)/[C05](https://github.com/Ikram10/chartemis/issues/176) before [N05](https://github.com/Ikram10/chartemis/issues/180)). Proposals may run in parallel. Split design, lab and live work into distinct PRs. Reference the issue until its final acceptance step.

## Finish

Run the checks in AGENTS.md section 5. Record actual results, omissions and relevant screenshots in the PR. Use `git diff --name-only <base-sha>...<head-sha>` for the actual PR scope. Link dependencies, list remaining work and add a handoff note. The active owner reconciles merged decisions in the handoff.

For schema work, provide exact migration order, environment, rollback plan, local checks and deployment dependencies. Ikram reviews each environment separately and runs remote deployment and verification. Record verified results separately from Git merge status. Never infer production state from a staging test or a merged PR.
