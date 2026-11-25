# Phase 3 — Models (strategies), versioned

Approved by Ikram on 24 Nov 2026. Goal: the Models become real. SLQ, Traditional SMC and SMC 2.0 are saved per user and editable in the app. They are versioned: an edit creates a new version, and later reviews keep the version they were graded on (CLAUDE.md non-negotiable 3). The lab screens (`/lab/strategies/...`) were approved on 21 Nov.

**Exit (master-plan §5):** an edit creates a new version; old versions never change; the three models are seeded per user from the docs. Reviews arrive in Phase 4, so "old reviews keep their criteria" is proven here by locked published versions and a test.

## Decisions (Ikram, 24 Nov 2026)

| # | Decision |
|---|---|
| Q98 | You edit criteria, automatic fails and tags in the app. Publishing creates a new version and shows the change as a diff to copy into the docs and the claude.ai Trading project. |
| Q18 | Any automatic fail makes the verdict "Rule break, review required", whatever the stars, and adds its Mistakes tag (`no dxy confirmation`, `dual sweep violation`, `wrong trigger`). Written into audit_rubric §1. |
| Q29 | A discretion trade has no model. It keeps the `discretion` Setups tag and carries News, Execution Window, Session and Mistakes (every mistake except `dual sweep violation`, `wrong trigger` included). Written into playbook §8 and audit_rubric §4. |
| Q102 | audit_rubric is now **v3.5** (24 Nov), because §1 and §4 changed for Q18 and Q29. `RUBRIC_VERSION` and the seed source follow it; the lab's version 1 stays pinned to v3.4. |
| Q99 | Each model has an optional checklist you write: groups of rules, each scoped to always, winners, losers or breakevens. It starts empty, sits below the rubric, and has follow rates once trades exist. |
| Taxonomy | Versioned on its own, shared by all three models and by discretion trades, because tags are shared (Q69). The rubric, automatic fails and checklist are versioned per model. |
| Draft, then publish | An edit starts a draft copy. Publishing needs a change note, gets the next version number and locks the version in the database. A draft is private and never used for grading. |
| Seeds | Version 1 comes from core `seedPayload()`, built from the constants the doc tests check, so the seed and the docs can't drift. Seeded per user on first use (Q14 pattern). |
| Fixed models | The three models stay fixed in V1. You can rename a model's label and change its colour. Adding or deleting a model waits for a later phase. |
| Q104 | An edited version says what it came from: "Version 2 · edited from version 1 (rubric v3.5)". A new draft's `source` is blank (0013). |
| Q105 | Q18 is a fixed rule in core, not versioned: it applies to every version and can't be switched off. |
| Q100 | Both publish refusals stay: no dual sweep on Traditional SMC; each fail's Mistakes tag is in the latest published taxonomy. Q106 adds a third. |
| Q106 | Third publish refusal: an automatic fail's Mistakes tag must be used on the model (Q55; no `dual sweep violation` on Traditional SMC). |
| Q107 | A rubric criterion is one line (audit_rubric §1 is a table). The editor turns a line break into a space; core and 0013 refuse one. |
| Q108–Q109 | Each automatic fail adds only its own Mistakes tag: No DXY confirmation → `no dxy confirmation`, Dual sweep → `dual sweep violation`, Wrong trigger → `wrong trigger`. Shown as fixed text; core and 0013 refuse any other. |
| Q103 | Tags carry a stable `lineage_id`, copied into each draft; reports group by category key + lineage, named from the latest published version. Trade tags and reviews point at published versions only (trigger in Phase 4). |
| Q110 | Doc-stated tag structure is enforced, not edited: kept categories and tags keep their models, setup model and pick group; no new pick tags; pick tags stay; each model and discretion keeps a setup tag. Core and 0014. |
| Q111 | Phase 4 checks a trade's tags against the taxonomy version it was tagged on. |
| DXY / A+ | The DXY direction check and the A+ note stay read only from core, labelled as such; not versioned. |

## 3A — Data and core (branch `phase-3a-strategies-data`)
- [x] **Core `packages/core/src/strategy/`:**
  - `reviewVerdict` and `mistakeTagsFor` (Q18);
  - `StrategyContent` / `TaxonomyContent`, `defaultStrategyContent`, `strategyProblems`, `taxonomyProblems` (the same publish checks as the SQL);
  - `versionDiff`, `taxonomyDiff`, `diffForDocs` (Q98);
  - `seedPayload()`.
  `checkTradeTags` takes `"discretion"` (Q29). The Model category is scoped to the three models, and `TAXONOMY_VERSION` is now 2026-11-24.1.
- [x] **Migration `0012_strategies.sql`:**
  - tables: `strategies`, `strategy_versions`, `rubric_criteria`, `auto_fail_rules`, `rule_groups`, `rules`, `taxonomy_versions`, `tag_categories`, `tags`;
  - RLS, column grants and composite foreign keys;
  - lock triggers on published versions: share-locking the parent, so an edit in flight can't land after Publish, with the user-removal cascade still allowed;
  - publish checks: five criteria and a change note; no dual sweep on Traditional SMC; each fail's Mistakes tag in the taxonomy; a taxonomy keeps its Setups and Mistakes categories and every Mistakes tag a fail uses;
  - definer functions: `seed_strategies`, `start_draft`, `publish_draft`, `discard_draft`, `start_taxonomy_draft`, `publish_taxonomy_draft`, `discard_taxonomy_draft`.
- [x] **Checks:** Vitest; `rules-auditor` and `db-security-auditor`; 0012 on staging (24 Nov), where `strategies_rls.sql` gives `ALL_CHECKS_PASSED` and the accounts and allowlist checks still pass; types regenerated.
- [x] 0012 on prod (24 Nov, Ikram's go-ahead): the strategies, accounts and allowlist checks pass there.

## 3B — Real Models pages (branch `phase-3b-models-pages`)
- [x] Real `/models` and `/models/[model]` with the approved tabs (Overview, Rules, Taxonomy, Trades, Missed, Notes, Versions). They reuse `components/models/*` with data passed in, as 2B did for Settings. Trade figures show "—" until Phase 4.
- [x] Seed on first visit: `seed_strategies(seedPayload())`.
- [x] The sidebar's Models item goes live.
- [x] Q18 display: a review with an automatic fail shows the "Rule break, review required" verdict with the fail flag.
- [x] Ikram checks on the PR preview (staging) that the three models seed once and the SLQ rubric matches audit_rubric v3.5. **3B approved by Ikram (24 Nov)** on PR #23.

## 3C — Editing and versions (branch `phase-3c-models-editing`)
Two stacked PRs: **3C-i** (model editing, publish, Versions, migration 0013 with `save_draft`) and **3C-ii** (taxonomy editor in Settings → Tags). Lab routes use path segments, not query strings, because of the hidden-copy issue with query routes.
- [x] **Lab first** (Q15): `/lab/strategies/slq/edit`, `/edit/publish` (the publish dialog) and `/versions/2` (a version diff), for approval.
- [x] **Edit rubric:** a draft of the five criteria and the automatic fails, then a publish dialog with the diff, a change note and "Copy for the docs".
- [x] **Taxonomy editor:** categories and tags with descriptions and model scope, versioned the same way. Tags keep their `lineage_id` (Q103, migration 0014). Q110 keeps the playbook's tag structure.
- [x] **Migration 0014** on staging (24 Nov): `tags.lineage_id`, `save_taxonomy_draft`, Q55 in reverse and Q110 at publish; checks pass.
- [x] **Lab (Checkpoint A):** `/lab/settings/tags/edit`, `/edit/publish`, `/edit/refused`, `/versions`, `/versions/2`, `/draft-open`. **Approved by Ikram (24 Nov)** on PR #25.
- [x] **Real pages (3C-ii):** `/settings/tags`, `/categories`, `/versions`, `/versions/<n>`, `/edit`; server actions; e2e.
- [x] Ikram's staging test on the PR #25 preview: **3C-ii approved (24 Nov)**. 0014 on prod (24 Nov); checks pass.

## For the Phase 4 spec
- `checkTradeTags` checks a trade's tags against the taxonomy version it was tagged on, not the constant `TAXONOMY` (Q111).
- Trade tags and reviews point at published versions only, by trigger (Q103).
- [x] **Checklist (Q99):** groups and rules with outcome scope, in the draft.
- [x] **Versions tab:** each published version, its date, note and diff. Older versions are read only.
- [x] **Migration 0013:** `save_draft` (the only write path for a version's rows), blank `source` on new drafts (Q104), the Q106–Q109 refusals; on staging and prod (24 Nov), where the strategies, accounts and allowlist checks pass.
- [x] **Real pages (3C-i):** `/models/<model>/edit`, server actions `saveDraft` / `publishDraft` / `discardDraft` (stale-tab refusal), `/models/<model>/version/<n>`, "Continue draft" on Rules and Versions. Lab also has `/lab/strategies/traditional-smc/edit` and `/slq/versions/1`.
- [x] Ikram checks on the PR preview (staging): edit, publish, version 2 and its diff, version 1 unchanged, discard. **3C-i approved by Ikram (24 Nov)** on PR #24.
- [ ] Rename from the Models row menu (still "Soon").
- [x] **3C-ii carry-overs:** reverse Q55 (core and SQL); `taxonomyDiff` compares `src`, category order and tag order.

## Verification
1. Unit tests:
   - Q18 verdicts;
   - the Mistakes tag mapping;
   - discretion tags;
   - the diff;
   - the seed against the docs, cell by cell.
2. On staging (`strategies_rls.sql`):
   - a published version can't be edited or deleted;
   - a draft is private;
   - a second user sees nothing.
3. On each PR: `pnpm typecheck`, `lint`, `test`, `build` and `e2e`, plus `pnpm screens`, `ui-reviewer` and `rules-auditor`.
4. Ikram, on the preview: edit SLQ star II, publish, see version 2 with its diff, and confirm version 1 is unchanged.
