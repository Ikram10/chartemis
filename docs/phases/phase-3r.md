# Phase 3R — Models and accounts rebuild

Approved by Ikram on 25 Nov 2026, with two notes (Restore my setup; archiving a linked Mistakes tag warns). Discretion corrected the same day: it is a flag on a trade, not a model. Replaces the versioned Phase 3 layer (`phase-3.md`, kept as history) before Phase 4.

## Context
On 25 Nov 2026 Ikram changed Chartemis's direction. It is now a commercial product, and the app is the source of truth. The full analysis is in `docs/research/ux-review.md`, and the decisions are recorded in the handoff ("Decided on 25 Nov") and in CLAUDE.md.

Phase 3 is not a fit for that direction:
- It built three fixed, versioned models, with draft → publish → diff → copy to docs.
- It added a separately versioned taxonomy with Q110 locks.
- Accounts start with every rule off.
- The personal risk, news and session rules are constants in core.

Phase 4 (trades and grading) must not be built on top of this. 3R replaces the model and tag layer, makes the rule settings per-user, adds account blueprints, and designs fast grading as a lab screen before Phase 4 builds it.

Prod has one user (Ikram), seeded models and **no trades**, so the swap costs one migration.

**Exit:**
- Unlimited models, edited inline with Undo; templates for SLQ, Traditional SMC and SMC 2.0.
- One tag library.
- Per-user risk, session, news and instrument settings.
- Accounts added from blueprints in 3 steps, with buffers in $ and R.
- An approved grading-panel lab.
- Desktop first: mobile is out of scope for 3R (Ikram, 25 Nov 2026) and comes in a later phase.
- The fixture month's figures are unchanged.

## Decisions (Ikram, 25 Nov 2026)
| # | Decision |
|---|---|
| Direction | Commercial; the app is the source of truth; the trading docs are the template source only (Q-F). Unlimited models (create, rename, reorder, archive; delete only if unused). |
| Rules | A model has rule groups. Each rule is one line plus an optional detail, with a kind (**Check · Hard rule · Info**), an applies-to (always / winner / loser / breakeven), and an optional Mistakes tag added on a miss. |
| Q-B | A group can be a **graded section**: it passes only if all its applicable rules are met. Score = sections passed ÷ graded sections (shown as stars when there are 5), otherwise rules met ÷ applicable rules. Info never counts. |
| Rule break | **"Rule break" = any hard rule missed, a score below the model's optional pass mark, or a risk above the risk cap (Q120, 26 Nov; never blocks Save; a discretionary trade keeps "Discretionary").** Ikram's templates use pass mark 4 of 5 (audit_rubric: 3/5 or below = rule break), so the 3 Nov fixture stays a rule break. |
| Auto-fails | In the templates, the three automatic fails are **hard rules inside their sections**: No DXY confirmation and dual sweep in II, wrong trigger in III. |
| Q101 | **Discretionary is a flag on a trade, not a model** (Ikram, 25 Nov; replaces the built-in Discretion model). A discretionary trade deliberately breaks part of a model's rules (for example entering early without confirmation), or is an idea outside the playbook. It names the model it partly follows when there is one, or none. With a model it is graded against that model's rules, and its verdict reads **"Discretionary"** in place of "Rule break". The discretion risk cap (settings; Ikram's is 0.5%) is checked on every discretionary trade. Model stats show the rule-following trades by default, with a toggle to include the discretionary ones and a comparison. playbook §8, audit_rubric §4 (v3.6) and risk_management §1 are updated. |
| History | Edits are live, with autosave and Undo; no draft, publish, diff or versions. Phase 4 stores a per-trade snapshot. Rule ids are stable, so a reworded or archived rule keeps its history (Q-D). |
| Tags | One library. No versions, no Q110 locks. Categories have `pick_one` and `required`; tags and categories can be scoped to models. Execution Window, Session and Model stop being tag categories (they are derived or are the model). |
| Templates | Copied when you create a model; later doc changes never reach existing models. |
| Q-C | Risk, news, sessions, execution windows, time zone and instruments are per-user settings. |
| New users | They pick a market template (for example "London/NY FX"); risk rules start off until set. Restore my setup is the **London/NY FX setup** (3 models + tags), offered to everyone on the empty Models page and in New model (decided 25 Nov, 3R-i-c); its risk and session settings join it in 3R-ii-a. |
| Q-A | Account blueprints prefill **typical** values per category, labelled "Typical values — check your firm's terms". Users can save any account as a blueprint. No named firm presets yet. |
| Q-E | Inter page titles were tried on the lab first. **Decided 25 Nov: Inter 600 24/30** (3R-0b, PR #27). |

## Sub-phases (one PR each, stacked)
| PR | Branch | Scope | Checkpoint |
|---|---|---|---|
| 3R-0a | `phase-3r-decisions` | Commit this spec and the docs already edited. Fix B1 (`MODEL_TAB_LABEL` moves out of the `"use client"` `components/models/model-detail.tsx` into a plain module) and B2 (`metadata` on the 3 `settings/accounts` pages). Update master-plan §4–§5 and the 6 subagent definitions (see Risks). | Ikram reviews the PR |
| 3R-0b | `phase-3r-0-titles` | Lab variant with Inter page titles in both themes. *(The mobile layout fix moved to a later phase: desktop first, Ikram 25 Nov.)* | Inter titles yes or no |
| 3R-i-a | `phase-3r-i-core` | Core only, additive: `models/` (types, `gradeScore`, `verdictOf`, `isAPlusGrade`, `missedRuleTags`, `resultProblems`, `modelProblems`, `applyOp` / `invertOp`, `checkTags`, `snapshotOf`), `templates/` (the 3 models and the tag library, every rule with `src`) and the `GradeSnapshot` type. Old `strategy/*` stays until i-c. | — |
| 3R-i-b | `phase-3r-i-lab` | Lab on an in-memory store: `/lab/models` (list, New model ▾, drag reorder, archived), `/lab/models/slq/rules` (inline editor: editing, saving, conflict, Undo), `/lab/models/new`, `/lab/settings/tags`. | **Template wording**, editor, tag library |
| 3R-i-c | `phase-3r-i-live` | Migration 0015 + `models_rls.sql`, types, `lib/models` rewrite (tags included), real pages, the London/NY FX setup, deletions, e2e. | Ikram's staging test, then prod |
| 3R-ii-a | `phase-3r-ii-core`, `phase-3r-ii-lab`, `phase-3r-ii-live` (three stacked PRs) | Core settings parameters, migration 0016 + `settings_rls.sql`; Settings → Risk, Sessions & windows, News, Instruments (lab first). | Settings screens (Checkpoint A approved 26 Nov) |
| 3R-ii-b | `phase-3r-ii-b-core`, `phase-3r-ii-b-lab`, `phase-3r-ii-b-live` (three stacked PRs, D4) | Blueprints, the 3-step Add account with live preview, buffers in $ and R, Save as blueprint, Promote account (migration 0017 in ii-b-3). | Flow and preview (Checkpoint A after ii-b-2) |
| 3R-iii | `phase-3r-iii-grading-lab` | Lab only: grading queue and panel on fixtures, keyboard flow (1–9, A, M, E, Enter), live score and verdict, a snapshot preview. | Grading panel |
| 3R-iv | `phase-3r-iv-shell` | Hide "Soon" items, move explanations into tooltips, onboarding skeleton (market → account → risk → model; the first-trade step is hidden until Phase 4), Getting started card, Today card. *Decided 26 Nov: "Today" and Prepare → Grade → Close.* | Today and onboarding |

Order: 0a → 0b → i-a → i-b → i-c → ii-a → ii-b. 3R-iii can start after i-a (better after ii-a's core). 3R-iv comes last.

## Schema
**0015 `models_rebuild.sql`**
- **Pre-flight on prod (read-only):** count versions above 1, drafts, and non-seeded rules and tags. If there are any, export them as JSON for Ikram first.
- **Retire 0012–0014:** drop their functions and triggers, then `drop table … cascade` on the 9 tables.
- **Tables:**
  - `models`: `name` 1–60, unique among active; a `slug` kept across renames; `description`, `icon`, `colour` (token list), `sort`, `min_r`, `pass_mark` (nullable), `template_key`, `archived_at`, `rev`.
  - `rule_groups`: `model_id`, `title`, `graded`, `sort`, `archived_at`, `rev`.
  - `rules`: `group_id`, `text` (1–200, no newline), `detail`, `kind` check/hard/info, `applies_to`, `mistake_tag_id` (none on info; must be in the user's Mistakes category; `on delete restrict`), `sort`, `archived_at`, `rev`.
  - `tag_categories`: `label`, `description`, `kind` mistakes/setups/custom (one mistakes per user), `pick_one`, `required`, `template_key`, `sort`, `archived_at`.
  - `tags`: `value` unique among active in a category; `description`, `aliases`, `template_key`, `sort`, `archived_at`.
  - Scope join tables `tag_category_models` and `tag_models`. No rows = all models.
  - Every table has `user_id`, RLS, composite `(id, user_id)` foreign keys, and no direct writes.
- **RPCs** (`security definer` with `search_path = ''` and their own `auth.uid()` check, so the tables stay select-only; decided 25 Nov, 3R-i-c):
  - `apply_model_ops(model, ops jsonb)` applies a batch in one transaction:
    - ops: model/group/rule create, update, move, archive, restore;
    - each update carries `expected_rev`, and a mismatch raises 40001;
    - creates use client uuids and are idempotent;
    - a move renumbers sibling `sort` values.
  - `create_model(id, payload)` (blank or from a template) is idempotent and upserts the template's tags by `template_key`; `apply_setup(payload)` adds a setup's models you don't already have.
  - `duplicate_model`, `delete_model` (refused if referenced), `apply_tag_ops`, `ensure_user_defaults()` (the Q14 pattern: empty Mistakes and Setups tag categories).
  - Seeding is otherwise opt-in, apart from Restore my setup.

**0016 `trading_settings.sql`** (as built; see "Done in 3R-ii-a-3")
- `trading_settings`, one row per user:
  - typed nullable risk columns (null = off): risk %, discretion %, daily stop %, max trades per day, max open risk %, drawdown trigger, reduced risk and restore fraction;
  - `time_zone` and `anchor_zone`, checked by `settings_zone_ok` (the 0006 name pattern and `pg_timezone_names`);
  - `sessions`, `execution_windows` and `news` as jsonb lists with stable item ids and shape checks (a SQL `settings_problem()` mirroring core);
  - `template_key`, `rev`, `instruments_rev`.
- `instruments` (symbol, label, asset_class, pip_size, pip_value_kind and amount, sort, archived_at) is a table because Phase 4 trades get a foreign key to it (`unique (id, user_id)`).
- RPCs `save_trading_settings(p_settings, p_rev)` and `save_instruments(p_rows, p_rev)` (the whole list), and `apply_setup` replaced to add the trading settings.

**0017 `account_blueprints.sql`**
- `account_types.category` (prop_challenge / prop_funded / personal / demo / backtest / custom, backfilled by name).
- `accounts.promoted_from_id`; `stage` stays in the database but leaves the form.
- `account_blueprints` (name, category, firm, currency, size, rules jsonb shaped like `account_rules`, from_account_id).
- The system blueprints are core constants, not rows.
- `promote_account()` creates the next account and archives the old one, atomically. Money maths still runs only through `save_account` and `account_rules`.

**Phase 4 snapshot (core type only):** `GradeSnapshot { schema: 1, gradedAt, outcome, discretionary, model {id, name, passMark}, groups [{id, title, graded, rules [{id, text, kind, appliesTo, mistakeTag, result met/missed/na, reason?}]}], score {basis, passed, total}, verdict (ok / rule-break / discretionary), riskCapPct }`. Phase 4 adds `trades.discretionary` (bool) and `trade_reviews.snapshot` and `trade_rule_results(rule_id, result)`.

## Core (`packages/core`)
- **Ids become strings:**
  - remove the `ModelId` and `Pair` unions;
  - move `RUBRIC_CRITERIA`, `AUTOMATIC_FAILS`, `DXY_DIRECTION_CHECK` and `A_PLUS_*` into `templates/` (DXY and A+ become Info rules);
  - `RULES` becomes `TRADING_TEMPLATE_IKRAM`, keeping each `src`.
- **Template wording:** splitting each star cell into one-line rules must not invent anything. Every rule carries `src`, a test checks that each rule's text is a clause of its audit_rubric cell, and Ikram approves the wording at the i-b checkpoint.
- **Settings as parameters (ii-a):**
  - `sessionAt`, `executionWindowAt`, `deriveWindow` and `deriveSession`, `newsRestriction`, `riskCapPct`, `drawdownRiskState` and `maxLossPerDay` all take the user's settings (no defaults);
  - new `pipsBetween(a, b, instrument)` replaces the web's hard-coded `PIP = 0.0001`;
  - the DST-mismatch logic comes from the display and anchor zones.
- **Reuse:**
  - keep the pure `accounts/limits.ts`, `drawdown.ts`, `progress/progress.ts`, `trade/r.ts`, `stop.ts` and `excursion.ts`;
  - `reviewVerdict` and `mistakeTagsFor` are replaced by `verdictOf` and `mistakeTagsFor(rules, results)`.
- **Delete in i-c:**
  - `strategy/diff.ts`, `versions.ts` and `seed.ts`;
  - `strategyProblems`, `taxonomyProblems`, `LOCKED_CATEGORIES` and `verdictForStars`;
  - the `*_VERSION` constants (not done: `RUBRIC_VERSION` and `TAXONOMY_VERSION` stay in `config/` with the fixture trade screens until Phase 4; removed in 4A-ii, 26 Nov).
- **Guard test:** app code outside `lab/` and the template path may not import `templates/`.
- **Fixtures:**
  - a lab adapter `fixtureGrade(trade)` maps `failedStars` and `autoFail` onto the template rules, with deterministic ids;
  - `disciplineScore` (in `lab/trades-data.ts`) becomes the mean of graded-section pass rates, which gives the same number with 5 sections;
  - a test asserts that every fixtures.md figure, star and rule-break flag is unchanged.

## Web (`apps/web`)
- **Delete (i-c):**
  - `components/models/{model-editor, publish-dialog, version-diff, version-detail, published-notice, app-model-editor, models-edit-page}`;
  - `components/settings/{taxonomy-editor, taxonomy-versions, app-taxonomy-editor}`;
  - the routes `models/(focus)/*`, `settings/tags/{edit, versions}` and their lab copies;
  - `lib/taxonomy/*`, `lib/models/draft-input.ts`, the fixed `MODEL_SLUGS`;
  - `lab/{model-editing-data, taxonomy-editing-data}.ts`;
  - the Versions and Taxonomy tabs.
- **Build (i-c):**
  - `/models`: list, CRUD, drag reorder, archive and restore;
  - `/models/new`: Blank / Duplicate / From template;
  - `/models/[slug]` and `/models/[slug]/[tab]` (Rules is the inline editor);
  - `/settings/tags`: the library;
  - `lib/models/{data, actions, mapping, ops-input, templates}.ts`; the setup action.
- **Autosave:**
  - the client applies core `applyOps` locally and queues the ops;
  - text is debounced at 600 ms; toggles, moves and archives send at once; the queue flushes on Enter, blur and pagehide;
  - one server action, `applyModelOps`, follows the `lib/models/actions.ts` pattern (unknown args → `requireUser` → parse → RPC → `refused()` → `revalidatePath`);
  - the status reads "Saving… / Saved / Couldn't save · Retry"; on 40001 the row reloads with a note;
  - Undo is a client stack of inverse ops (Ctrl+Z and a toast).
- **ii-a:**
  - `/settings/{risk, sessions, news, instruments}`, each with "Start from a template";
  - the read-only "Your rules (all accounts)" card (`PERSONAL_RULES` in `lib/accounts/model.ts`) goes *(superseded by C5 in ii-a-3: the card stays and lists your saved risk rules)*;
  - the trade pane and import use `pipsBetween` *(done in ii-a-1 for the lab's fixture screens; the real trade pane and import come in Phase 4)*.
- **ii-b:**
  - Add account in 3 steps (blueprint → size and basics → rules as sentences), with the live preview built from `components/accounts/challenge-card.tsx` and `lib/accounts/challenge.ts`;
  - Save as blueprint and Promote on the account page;
  - the account page opens on its status;
  - core `buffers()` gives daily and max loss left in $ and in R *(done in ii-b-1)*.

### 3R-ii-a (26 Nov)
- **Decided (Ikram, 26 Nov):**
  - **News rules are picked from a built-in list.** Core's news catalogue holds each release's calendar patterns, moved unchanged from risk_management §4. A user turns releases on and chooses for each: block the session, block ± N min, or warn. They also set the cancel-limits lead time and the late-release rule. There is no pattern editing.
  - **Q113:** a discretionary trade still misses Playbook match, whether or not it names a model (Q63 stands).
  - **Q114:** anchored sessions are for northern pairs only. `settingsProblems` refuses an anchor when either zone keeps summer time in January (a southern-hemisphere zone); those users write their times in their own zone.
- **Plan:** three stacked PRs, like 3R-i:
  - ii-a-1, core (`phase-3r-ii-core`);
  - ii-a-2, the lab Settings → Risk, Sessions & windows, News and Instruments pages (Checkpoint A);
  - ii-a-3, live: 0016, `settings_rls.sql`, the real pages, and the setup gains the trading settings.
- **Done in ii-a-1 (core):**
  - `settings/` (types, `NEWS_CATALOGUE`, `settingsProblems`, `instrumentProblems`) and `templates/trading.ts` (`TRADING_TEMPLATE_LONDON_NY`, Ikram's two instruments, `MIN_R_TEMPLATE`, with sources);
  - every rule function takes the user's settings, with no defaults:
    - sessions and windows on a display zone with an optional anchor zone (Ikram: UK anchored to New York, with a normal gap of 5 hours taken from mid-January);
    - news on the user's release list;
    - `riskCapPct` (the lowest cap that applies, or none), `maxLossPerDay` (off = not applicable) and `drawdownRiskState`;
    - `pipValuePerLot(instrument)` and the new `pipsBetween`.
  - `RULES` now holds only the emotion list.
  - The lab reads the template through `lab/trading-settings.ts`. Until ii-a-3 the real app's session indicator and "Your rules" card read it through `lib/settings/template.ts`, the second file the guard allows.
  - A one-off check confirmed the template and catalogue equal the old constants. All the old tests pass on the template, new tests cover a Tokyo user (no anchor), a New York user (a session across midnight) and the checks, and the fixture month is unchanged.

- **rules-auditor (ii-a-1):**
  - The template matches the docs. It behaves identically to the old code across every 15 minutes of 2026–2028, on sessions, windows and news.
  - Fixed:
    - the top bar's session indicator takes the settings: their zone, the next session that allows entries, and a moon phase from the session's place in the day. There are no more hard-coded session ids;
    - Q113 is in `playbookMatch`;
    - overlapping execution windows are refused;
    - a release inside a session that began the day before blocks it;
    - a template test against the docs;
    - small text fixes.
  - **Applied, to confirm (Ikram):**
    - a discretion cap above the max risk is refused, as the drawdown's reduced risk already is;
    - the late-release rule can't block a session that starts before the one that triggers it.

### Done in 3R-ii-a-2 (26 Nov, branch `phase-3r-ii-lab`, lab only; Checkpoint A)
- **Checkpoint A approved by Ikram (26 Nov)** on the PR #33 preview. ii-a-3 (live, migration 0016) is below.
- **Settings menu:** a new group with Risk, Sessions & windows, News and Instruments.
- **Lab routes:**
  - `/lab/settings/risk` and `/risk/empty`: each rule is a sentence with its own switch; the drawdown rule is two sentences;
  - `/lab/settings/sessions`, `/sessions/empty` and `/sessions/problem`: your clock (zone, and optionally another zone's clock to follow, Q114), a 24-hour timeline with the execution windows beneath it, and sessions with their windows;
  - `/lab/settings/news`: the release list, each release with a rule (no trading the session, no entries near the release ± N min, or warn); cancelling pending limits; the late-release rule; sample releases shown in your time;
  - `/lab/settings/instruments`: a table with symbol, name, asset class, pip size and pip value per lot; add, move and archive.
- **Saving:**
  - changes autosave after a short pause, but only while core's checks pass (`settingsIssues` ties each problem to its field);
  - each page has Undo, Ctrl+Z and "Start from London/NY FX";
  - Risk, Sessions and News save as one document, so a problem on one page is named on the others, with a link to it.
- **Template values only:** a rule turned on starts from the template's value; with no template it can't be switched on. A new instrument starts like your first one.
- **Reviews:** ui-reviewer, ux-reviewer and rules-auditor findings fixed:
  - a problem on another page is named, with a link;
  - a sessions change that breaks the late-release rule turns it off and says so, and Undo restores it;
  - time fields commit as soon as they are complete, and the status says "Editing…" while a number is being typed;
  - an overlap is marked on both rows;
  - the drawdown inputs are marked one by one, and messages match what the user types;
  - Add window only fills a free gap inside its session;
  - the instruments template merges (same symbol keeps its id, yours it lacks are archived);
  - focus moves to the new or next row;
  - empty states have a primary "Start from London/NY FX";
  - the timeline shows windows, overlaps and a readable list of times;
  - instruments are a table;
  - the lab's "Your rules" card on Accounts now points to Risk.
- **Not yet:**
  - Trades per day, Open risk, Limit orders only and Stop never widened are saved, but nothing checks them before Phase 4's trades;
  - the real pages and 0016 are ii-a-3.

### Done in 3R-ii-a-3 (26 Nov, branch `phase-3r-ii-live`)
- **3R-ii-a-3 approved by Ikram (26 Nov)** on the PR #34 preview; merged after #31–#33. Q4 closed (USD/CAD pip size 0.0001 kept). **0016 on prod (26 Nov)**, on his go-ahead: all four checks pass there. 3R-ii-a is complete.
- **Migration 0016** (`trading_settings`, `instruments`):
  - one settings row per user (risk columns, null = off; sessions, windows and news as jsonb in core's shape; `rev` and `instruments_rev`); instruments are archived, never deleted;
  - RLS, select only; writes through `save_trading_settings`, `save_instruments` and the new `apply_setup`, each `security definer` with `search_path = ''` and an `auth.uid()` check;
  - `settings_problem` / `instrument_problem` mirror core `settingsIssues` / `instrumentIssues` and refuse with core's own words (see Tests);
  - `apply_setup` now also adds the London/NY FX trading settings, only while yours are not set up (no row, or rev 0), and the template instruments whose symbol you don't have active.
  - Saving instruments before any settings adds a baseline row (settings rev 0, time zone UTC), which still counts as not set up (Ikram, 26 Nov).
- **Tests:** `supabase/tests/settings_rls.sql` (passes on PGlite with `models_rls.sql` and `accounts_rls.sql`); `lab/settings-sql.test.ts` keeps 0016's news catalogue and limits in step with core.
- **Core:** `settings/payload.ts` (`settingsPayload`, `instrumentPayload`, without `src`); `setupPayload` gains `trading`, and its description no longer says "in a later update".
- **Web:**
  - real `/settings/{risk,sessions,news,instruments}` on the lab components; the four pages share one read and one store (a `(trading)` layout, `AppSettingsRoot`), as the lab does, so moving between them never raises a false conflict; a newer read (after the setup) replaces the store only while nothing is unsaved; menu items live;
  - each page checks the user itself; before the first save the page waits for the browser and takes its time zone (C3), so nothing flashes from UTC;
  - `lib/settings/{data,actions,mapping,input}.ts` with tests (`input.test.ts`, `actions.test.ts`); `refused()` moved to `lib/supabase/refused.ts`; a settings save and a setup on Models refresh the signed-in layout, so the session moon follows;
  - "Start from London/NY FX" comes from `lib/models/templates.ts` (`STARTER_TRADING`), still the one app file that reads templates; `lib/settings/template.ts` is gone;
  - the top bar's session moon reads your sessions (`SessionSettingsProvider`: a promise from the new `(app)` route-group layout, the fixture settings in the lab, none on the lab's new-user screens); no sessions, no moon;
  - Accounts → "Your rules (all accounts)" lists your saved risk rules (labels as on Risk), with a link to Risk; the Minimum reward line moved to each model's `min_r`. Lab: `/lab/app-shell/accounts` shows the card, `/lab/app-shell/accounts/new-user` the empty one.
- **Database review fixes:** `unique (id, user_id)` on instruments for Phase 4 trades; one active row per symbol as a deferred exclusion constraint; labels and symbols trimmed like JS `trim()`; the setup refuses passing 500 instruments; a row's own rev moves only when its values do.
- **Tests:** `lab/settings-sql.test.ts` now runs every migration on PGlite (a dev dependency) and checks 82 cases of `settings_problem` / `instrument_problem` against core, message for message, plus the real setup payload through `apply_setup`.
- **Accepted gaps:** SQL counts characters by code point and core by UTF-16 unit (core is stricter and runs first); time zones are checked against Postgres's tz names and core's Intl (same as 0006).
- **Not done (minor, from the reviews):**
  - no in-app leave guard on the settings pages (the browser's own leave prompt only), unlike the Models editor;
  - a user who already has all three models has no one-step way to add the London/NY FX trading settings: "Start from London/NY FX" on each of the four pages;
  - "All changes saved" shows before anything has been saved;
  - a change made while a conflict is shown is ignored silently;
  - an ended session offers Retry, not a sign-in link;
  - a new instrument ("NEW") autosaves before its symbol is typed;
  - News' "Add your sessions first" is not a link.
- **Applied choices, to confirm (Ikram):** C1 instruments save as a whole list; C2 never deleted; C3 no row until the first save, the browser's time zone meanwhile; C4 the setup never overwrites saved settings; C5 the Accounts card shows your values with no doc sources; C6 the session moon is a slot; C7 the catalogue listed in 0016 with a drift test.

### 3R-ii-b (26 Nov)
- **Decided (Ikram, 26 Nov):**
  - **D1, Prop funded blueprint:** the same loss limits as Prop challenge (daily 5% from the day-start balance at 00:00 Europe/Prague, max 10% static), no profit target and no minimum days. Labelled typical, as Q-A's challenge values are.
  - **D2, Promote:** opens the 3-step Add account prefilled from the account ("· Phase 1" becomes "· Phase 2", then "· Funded"; same size; rules copied) to adjust. Create makes the new account and archives the old one in one step (`promote_account`).
  - **D3, 1R for buffers:** your Risk per trade (Settings → Risk) × the account's balance now. With Risk per trade off, buffers are in money only and say why.
  - **D4:** three stacked PRs, as ii-a: core (`phase-3r-ii-b-core`), lab for Checkpoint A (`phase-3r-ii-b-lab`), live with 0017 (`phase-3r-ii-b-live`).
- **To confirm at Checkpoint A, D3's 1R:** Risk per trade is your cap (`maxRiskPct`). On a discretionary trade (0.5%) or after the drawdown cut, the risk actually taken is lower, so "R left" counts in full-risk trades. Built as decided; Ikram to confirm the wording on the screens.
- **Proposed, to confirm at Checkpoint A:** size chips 10k to 200k or typed; base balance, trailing base, rules source and the firm news warning behind "Show advanced"; Stage leaves the form (the column stays); the breakeven band in step 3 as well as on Trading; the account page opens on its status with Edit, Save as blueprint and Promote; My blueprints can be renamed and deleted and never hold a name or dates; buffers on the Dashboard card, the account status and the add-flow preview (the Today card is 3R-iv).
- **Done in ii-b-1 (core):**
  - `accounts/buffers.ts`: `oneR` (D3), `bufferLeft` and `buffers`, on the existing floors from `limits.ts` (exactly on the floor is 0 left and hit, Q85; unknown equity or a floor that can't be placed says so). `today` is the smaller of the daily and max buffers and names the one that binds (A9). "R left" counts units of risk, not full stops (a full stop is about 1.05R after costs).
  - `accounts/blueprints.ts`: `AccountCategory`, `SYSTEM_BLUEPRINTS` (Q-A, D1; no firm named; the daily basis and reset come from the Q71 form defaults), `TYPICAL_VALUES_LABEL`, `ACCOUNT_SIZES` (proposed), `blueprintProblems` (the account form's own limits and words, enums checked), `categoryOfType` (for the 0017 backfill: any backtest type stays backtest; a renamed seeded type is custom).
  - `promotionDraft` (D2): Phase 1 → Phase 2 keeps the challenge and its rules; Phase 2 → Funded becomes funded and **keeps only the loss limits** (D1 applied to D2); any other name gets " · Next", then " · Next 2"; names stay within 80 characters; "Phase 1.5" and "Phase 12" are left alone.
  - Tests: `accounts/buffers-blueprints.test.ts`. That each blueprint passes the account form's own checks is tested in ii-b-2, where blueprints map to the form.
  - rules-auditor and docs-sync-auditor findings fixed; the 1R question is listed for Checkpoint A.

### Done in 3R-iv so far (26 Nov, branch `phase-3r-iv-shell`, stacked on #39; no migration)
- **Decided (Ikram, 26 Nov):**
  - the label is **Today**;
  - the day has three moments, **Prepare → Grade → Close**;
  - onboarding is a **Getting started** card on the Dashboard;
  - what has no data yet is **hidden until real**, with no "Soon" anywhere in the live app (the lab still lists every screen, unbuilt ones marked Soon, as its index of what is coming).
- **Shell (live app):**
  - the sidebar lists only built screens (Dashboard, Models, Trading accounts), with no Add trade or Help;
  - the Settings menu lists only built pages;
  - the Dashboard has no Filters, Date range or Start my day banner before trades;
  - the No trades state has no Import button.
- **Titles:** the "Tracking" breadcrumb is gone everywhere (`PageHeader.breadcrumb` is optional).
- **Tooltips:** a shared `InfoTip` (`components/info-tip.tsx`), also used by `DashboardCard`.
  - The mixed-currency note and the Models list's small-sample line moved behind (i).
  - The live pages' other lines were already one short sentence. The long explanations ux-review U3 named are on lab-only screens (Progress, the fixture Models pages), which Phases 4–5 rebuild.
- **Getting started:**
  - `lib/onboarding/steps.ts` (`setupSteps`: time zone & sessions, instruments, first account, risk per trade, first model; `offerSetup`; the first-trade step is hidden until Phase 4);
  - `lib/onboarding/data.ts` (`loadSetupProgress`: reads only, a head-count of active models, no first-use write);
  - `lib/onboarding/actions.ts` (`dismissGettingStarted`: an httpOnly cookie holding the user's id; nothing in the database);
  - `components/dashboard/getting-started.tsx`. One primary action is on the next step; the card goes once every step is done or it is dismissed.
- **Today card:** `lib/today/today.ts` (`todayView`, `rulesInForce`) and `components/dashboard/today-card.tsx`. It shows the date in your zone, the next session that allows entries, what each account can still lose today in money and R (from `challengeView`, never added across currencies), risk per trade and the discretionary cap, and your rules in force. With nothing set it isn't shown.
- **Lab Today:**
  - `/lab/start-my-day/*` is titled Today;
  - its tabs are Prepare, Grade (→ `/lab/grade`) and Close;
  - the moon fills by thirds (`todayStages`, derived from the fixture ritual, so `fixtures.md` is unchanged);
  - Finish my day became **Close day**.
- **Lab:** `/lab/app-shell` (0 of 5), `/with-account` (1 of 5; Today in money only), and the new `/today` (set up: Today in money and R, rules, next session), each with the challenge cards as the app shows them.
- **Tests:** `steps.test.ts`, `today.test.ts`, the three-moment tests in `start-my-day-data.test.ts`, `e2e/lab-app-setup.spec.ts` (axe in both themes; no Soon; dismiss; privacy hides money), and the updated Today and shell specs.
- **Reviews (ui and ux, server, rules, docs-sync), fixed:**
  - Getting started has five steps, each linking to the page that completes it (time zone & sessions, instruments, account, risk per trade, model). While the London/NY FX setup can still fill a step, "Use the London/NY FX setup" is the one gold action. Dismiss has Undo, and a failed dismiss says so.
  - "Can still lose today" shows once on the Dashboard: in the Today card, as its lead figure. The challenge cards there drop that row (`hideToday`). The lab pages now include the challenge cards, so the captures match what ships.
  - The Today card:
    - counts news **rules** apart from **warnings** (risk_management §4: a warning blocks nothing);
    - shows "Needs live equity" for an account whose limit needs equity (Q94);
    - leaves out archived accounts;
    - words R as the challenge card does ("≈ 4.9R at 1% risk");
    - doesn't repeat the Risk per trade step;
    - draws no placeholder on day one.
  - The live app has no notifications bell.
  - Today's page: Prepare and Close are the tabs, and Grade is a link in the day bar. Close day is secondary, with "1 trade not graded · Grade first" shown on the page, while a trade is left. The lab Dashboard banner's button opens the current step ("Grade 1 trade").
  - The setup progress read never takes down the Dashboard (on failure the card isn't shown). `challengeViews` is cached per request.
- **Kept as built (Ikram, 26 Nov):**
  1. The risk step is done once Risk per trade is set (buffers in R need it); the daily stop and drawdown rules are optional.
  2. On a no-trade day, Grade counts as done once the day is closed; Close doesn't wait for grading (Grade then stays open).
  3. Dismissing Getting started is remembered per browser (a cookie).
- **Not done (minor):** the KPI row and the No trades card still take space before the first trade (Gate D layout); the `/lab/empty/dashboard` Gate D screen is kept as history.

### Done in 3R-iii (26 Nov, branch `phase-3r-iii-grading-lab`, lab only; the grading checkpoint)
- **The grading queue and panel** (`/lab/grade`, ux-review §4.3, G1–G5, L1), on fixtures with nothing saved:
  - the queue: 19 Nov (unreviewed) and 12 Oct (No stop); "Practice on the month" loads the 11 reviewed trades ungraded, then the two (12 Oct last), to time the 30-second target; each chip shows the seconds taken;
  - the panel: the screenshot (paste or drop, kept in the tab) and the trade's numbers (R first, net coloured by R's result, stop, target, times, derived session and window) beside the model, its rule groups, the tags and an optional emotion; the score and verdict are the page's hero in a sticky footer, with Save & next;
  - the model starts on the one logged on the trade; with none (an import), it is suggested from your last graded trade on the same pair and session (core `suggestModel`);
  - the keys: `G` model, `↑ ↓` / `J K` groups (only those with something to grade, scrolled into view and announced), `1`–`9` cycle a rule (Met → Missed → N/A; never N/A on a hard rule; a group's tenth gradable rule onwards takes a click), `A` all met, `S` the next needed tag (a needed pick-one never un-picks itself), `M` Mistakes, `E` emotion, `D` Discretionary, `T` the stop, `Enter` save and next, `Ctrl+Z` undo, `?` keys, `Esc` back to the rules. Caps Lock doesn't matter; keys typed in a field are text. A clean trade is about 6 keys;
  - a missed hard rule shows Rule break on its row and asks for a reason (other misses: optional); a missed rule's Mistakes tag is added by itself and labelled so; tags beyond the needed ones and those on the trade sit behind "More tags (M)"; Discretion's old tag category isn't offered (the toggle is the flag, Q101);
  - a refusal to save says what is missing and takes you there (the reason, the stop, the needed tag, the rules left);
  - **no R, nothing assumed:** a trade with no usable stop can't be saved, with a model or without; its verdict stays "Not fully graded" (a missed hard rule still shows as a rule break); the stop is typed in the panel and counts on Enter or leaving the field; R then comes from core `computeR`, net of costs, and the result from ±0.1R;
  - Discretionary reads "Discretionary"; a risk above the cap (the discretion cap when discretionary, from your Risk settings) shows a flag; with no balance before the trade it says the cap can't be checked;
  - "What's saved" shows the snapshot (rules as graded, results, reasons, score, verdict, risk cap), only once the result is known;
  - `/lab/grade/done`: "All graded" with the count and average time; opened directly it grades the queue as a labelled sample.
- **Core:** `models/grade-input.ts` (`cycleResult`, `gradable`, `keyableRules`, `allMet`, `saveProblems`, `NO_OUTCOME`), `models/suggest.ts` (`suggestModel`); a snapshot keeps no reason on a rule that doesn't apply.
- **Lab:** `lab/grading-lab.ts` (store, `gradeView`, `startingModel`), `components/grading/*`, routes `/lab/grade`, `/[day]`, `/19-nov/{rule-break, discretionary, keys}`, `/done`.
- **Tests:** core `grade-input.test.ts`; `lab/grading-lab.test.ts` (each reviewed trade graded as its review saves exactly the fixture snapshot, A+ on the same seven days; 12 Oct can't be saved without a stop, even as Discretionary with no model); `e2e/lab-grade.spec.ts` (axe in both themes, the keyboard path to "All graded", a hard-rule miss and Undo, discretionary, keys in a field).
- **Reviews:** rules-auditor, ui-reviewer and ux-reviewer findings fixed (above). Not done (minor): the queue strip and the header controls stay two rows; Practice and the session's grades vanish on reload (lab store); the full-page capture shows the sticky footer mid-page.
- **Checkpoint (Ikram, 26 Nov): items 1–6 kept as built**, with the two Q120 choices below (exactly on the cap is within it; the risk-cap tag setting comes with Phase 4):
  1. keys `1`–`N` per group with `↑ ↓` between groups;
  2. one key cycles Met → Missed → N/A;
  3. the model starts on the one logged on the trade, else the suggestion from the same pair and session;
  4. a reason is needed on a missed hard rule only;
  5. a trade with no R waits for its stop and can't be saved without it;
  6. the per-trade timer is kept in Phase 4;
  7. *(decided 26 Nov, Ikram)* **Q120:** a risk above the cap never blocks Save, so real mistakes are logged honestly. It shows an inline warning when risk % > the cap, and the verdict is "Rule break" (core `isOverRiskCap`, `verdictOf({ overRiskCap })`; A+ withheld). A discretionary trade keeps "Discretionary" (Q101), with the warning. The Mistakes tag you link to the risk cap is added when over (`RiskCapOptions.capMistakeTagId`, "added: risk above the cap"). The London/NY FX template links none, because the docs name no such tag; the Risk setting and its column come with Phase 4. Only hard input errors block Save. From the rules audit: a linked tag outside the trade's model scope is not added (a note says so), so it can never block Save; with no model the verdict stays open; a trade with R but no balance before it says the cap can't be checked and gets no A+; a risk just over the cap shows more decimals so it never reads as the cap; non-finite values count as unknown. Not done: the legacy `isAPlusExecution` (fixture trade screens) has no cap input; no fixture trade is over 1%, and Phase 4 replaces those screens.
  8. *(decided 26 Nov, Ikram)* **Q121:** `GradeSnapshot` keeps `riskPct` and `r` (both `number | null`) beside `riskCapPct`, so the risk-against-cap check and the R-multiple stay as graded, even if the base balance or pip settings change later. "What's saved" shows them. Every fixture trade's snapshot is within 1% (tested).

### Done in 3R-ii-b-3 (26 Nov, branch `phase-3r-ii-b-live`, PR #38)
- **3R-ii-b-3 approved by Ikram (26 Nov)** on the PR #38 preview. Merging #36–#38 and 0017 on prod wait for his go-ahead.
- **0017 on staging (26 Nov, Ikram's go-ahead; prod untouched):** all four `supabase/tests` checks pass there; `database.types.ts` is regenerated from staging.
- **Migration 0017** (`account_blueprints.sql`):
  - `account_types.category`, backfilled from the name and backtest flag (any backtest type stays backtest; a renamed seeded type is custom); a check keeps backtest types in the backtest category; users can't set the category (a trigger sets backtest or custom); `seed_account_types` sets it, now `security definer` with its caller check;
  - `accounts.promoted_from_id`, with a composite foreign key to your own accounts;
  - `account_blueprints` (select-only, RLS): name (unique per user), category, firm, currency, size, breakeven band, limits in the `account_rules` shape (no payout dates or source), `from_account_id`;
  - `save_blueprint` (idempotent on its id; `blueprint_rules_problem` refuses what `account_rules` would, in plain words), `rename_blueprint`, `delete_blueprint` and `promote_account` (archives the old account, then `save_account` creates the next one and links it, in one transaction; refuses an archived or someone else's account and a currency change).
- **Tests:** `supabase/tests/accounts_rls.sql` now covers 0017 (categories, blueprints and their refusals, Promote, cross-user, anon, cascade); it passes on PGlite and on staging, as do `settings_rls.sql` and `models_rls.sql`.
- **Web:**
  - real `/settings/accounts/add` in three steps (`AddFlowLoader` loads your types with categories, blueprints, Risk per trade and today in your own time zone); `createAccount` returns the new id and the flow opens the account;
  - the real account page opens on its status, with Edit (`/edit`, the full form), Save as blueprint (built on the server from the saved account) and Promote (`/promote`, prop accounts only; `promoteAccount`);
  - the Dashboard's challenge cards show what can still be lost today in R, from your Risk per trade;
  - `lib/accounts/{promote,blueprint-form,sentences}.ts`, `rulesToFirm` / `blueprintRulesColumns` in `mapping.ts`, `loadBlueprints` in `data.ts`;
  - the lab's copy of the old new-account form is gone, with its tests; the form's checks stay tested on `/edit`.
- **Reviews (db-security, server, rules, ui, ux, docs-sync), fixed:**
  - 0017: the type seed locks and skips existing names again (two first visits at once); Promote is for prop accounts only, never into a backtest type, once per account (a unique `promoted_from_id`), and a retry after it worked returns the account it made; `blueprint_rules_problem` gives core `blueprintProblems`' first problem in its words (a PGlite drift test, `lab/blueprint-sql.test.ts`), and refuses a loss limit in money above the size; `save_blueprint` and `rename_blueprint` check every field in plain words and cap blueprints at 200; the backfill trims names as JS `trim()` does; the category trigger trusts only our own functions, not a setting;
  - server: the type seed runs only after the sign-in and allowlist check; Save as blueprint keeps one id until it succeeds; any line break is refused in names (core `LINE_BREAK`); rename and delete refresh the pages; Promote checks the account is an active prop account; a new account's taken name says "Choose another name"; new action tests (`lib/accounts/actions.test.ts`);
  - a blueprint's size is the account's **base balance** (every % limit uses it, and no loss limit can exceed it), and 0 minimum days in an older row means none;
  - pages: the account page is wide like the lab's, titled with the account's name, and after Create or Promote says what happened ("… created; … archived") and takes focus; Edit is titled "Edit <name>", returns to the account's status, has no Stage field and asks before leaving with unsaved edits; the Dashboard card reads firm · type · currency and links to its account; a selection that named a promoted account now names the new one; R left today says "until you set your Risk per trade" when none is saved yet, with a link to Risk; a non-prop account shows one "No firm rules" line with a link to add them; fees and payouts date in your own time zone, and the add flow's start date in the browser's until one is saved;
  - flow: leaving the add flow by any link out of it asks first; a server refusal marks its field and focuses it on the step it belongs to; Rename and Delete blueprint stay open with the reason when refused, show their progress, and Rename refuses a taken name; Delete is a neutral outline (Q27); rules copied by Promote carry no "typical values" note; the Save as blueprint confirmation sits beside the actions.
- **Questions for Ikram:**
  - Q117: a type you add is always custom, so it can't be a prop type (no Promote, and the prop blueprints can't pick it). Should Add type ask for the kind of account?
  - Q118: Promote copies the old account's base balance. If a funded stage starts again at its nominal size, should the next stage take the initial balance instead?
  - Q119: promoting a Funded account keeps all its rules and names it "… · Next". Intended, or should Promote stop at Funded?
- **Not done (minor):** unmapped database refusals still read "One of these values wasn't accepted"; the flow isn't kept across a reload; Enter on a blueprint card doesn't continue; the flow's Back adds a history entry.

### Done in 3R-ii-b-2 (26 Nov, branch `phase-3r-ii-b-lab`, lab only; Checkpoint A)
- **Checkpoint A approved by Ikram (26 Nov)** on the PR #37 preview, with the three points below kept as built: 1R stays the full Risk per trade (D3), the proposed defaults stand, and Promote's naming stands (Phase 1 → Phase 2 → Funded; other names get " · Next", as D2 says). Next: ii-b-3 (live, migration 0017).
- **Add account in three steps** (`components/accounts/add-flow/*`, one store held by the flow's layout, so Back keeps what you typed):
  - `/lab/settings/accounts/add`, step 1: the five blueprints and My blueprints (rename, delete); typical values labelled;
  - `/add/size`, step 2: name, firm, type, currency, size chips or a typed size, start date;
  - `/add/rules`, step 3: the firm's rules as sentences with their own switches, the breakeven band, and "Show advanced" (base balance, source, payout dates, the firm's news restriction);
  - a live preview of the challenge card beside steps 2 and 3, with what can still be lost today in money and R;
  - the lab opens part way through (Prop challenge, 100k, a name), so every step shows its content.
- **The account page opens on its status** (`/lab/settings/accounts/ftmo-100k`): "Can still lose today" as the page's hero (R leads in R mode and in privacy), the firm's rules as sentences, Edit (`/edit`, the full form), Save as blueprint and Promote. When the target is reached and the minimum days are met, it says so and Promote becomes the primary action. Promote is offered on prop accounts only.
- **Promote** (`/ftmo-100k/promote`, `/promote/rules`): the two last steps on a draft from `promotionDraft`, with the rules, source and payout dates copied (into Funded, the loss limits only); Create also archives the old account.
- **Challenge card:** "Can still lose today" leads, with the limit that binds and 1R; R left rounds down (`rLeftText`); a hit limit says "None today"; "Balance now"; neutral Clear chips; a visible target track. Two new states on `/lab/challenge/states`: Risk per trade off, and the max loss binding. The Dashboard's card grid fits as many cards as the width allows. The real Dashboard shows the today line only once Risk per trade is passed in (ii-b-3).
- **Data:** `lib/accounts/blueprint-form.ts` (blueprints ↔ the form), `lib/accounts/sentences.ts`, `lab/accounts-flow-lab.tsx`; tests in `lib/accounts/blueprint-form.test.ts` (every blueprint at every size passes the form's checks, the store, promote, R rounding). The current full Add account form stayed at `/lab/settings/accounts/new-form` until ii-b-3 replaced the real page (removed in ii-b-3).
- **Reviews:** ui-reviewer, ux-reviewer and rules-auditor findings fixed (rule fields that could show an old value, unit switches that now convert, typical values labelled on any rule switched on, problems behind Show advanced opened and focused, no second Create, focus after dialogs, duplicate blueprint names, the type cleared when none fits the blueprint, R rounded down, step bars and selection in neutral colours).
- **To confirm at Checkpoint A (Ikram):**
  - the proposed defaults above (size chips, Show advanced, Stage off the form, breakeven in step 3, opening on status, My blueprints);
  - **1R (D3):** on `/lab/challenge/states` "Max loss binds today" (−9% from the peak) the card says 1R = 1% of the balance, though your drawdown rule would cut risk to 0.5% there. Keep 1R as your full Risk per trade, or use the risk that applies now?
  - Promote's naming: names without "Phase 1/2" get " · Next" (as D2 says).
- **Not done (minor):** the flow isn't kept across a page reload (the browser asks before leaving with typed details); Edit's Cancel and Save return to the accounts list; no 2560-wide capture yet.

### Done in 3R-i-a (25 Nov)
- Core `models/` and `templates/` as above, with tests:
  - each template rule is checked against its own audit_rubric §1 cell;
  - the fixture month grades identically (stars, rule breaks, A+, Discipline 91), using the real failed-star reasons;
  - a guard keeps app code and core's rule modules away from the templates.
- Decided in code:
  - a Hard rule can't be marked "na" (an automatic fail applies whatever the stars);
  - a model with nothing to grade is "open";
  - a rule's Mistakes tag must apply to its model;
  - `discretion` has its own tag category so it can sit beside a setup tag *(the grading lab doesn't offer it since 3R-iii: the Discretionary toggle is the flag, Q101)*.
- **Not yet:** the discretion risk cap (0.5%) is not checked in grading *(since 3R-iii the grading lab flags a risk above the cap, Q120 asks whether it should block Save; nothing is stored until Phase 4)*.

### Done in 3R-i-b (25 Nov, branch `phase-3r-i-lab`, lab only)
- **Routes** (`/lab/next/*`; the approved `/lab/strategies` and `/lab/settings/tags` stay until 3R-i-c; moved to `/lab/models` and `/lab/settings/tags` in 3R-i-c):
  - `/models` (headline cards, your models with drag reorder, New model ▾: blank, template, duplicate; archive with Undo);
  - `/models/empty` (first visit: template gallery, one primary action);
  - `/models/new`;
  - `/models/[slug]` with Overview, Rules, Trades, Missed and Notes;
  - `/models/slq/rules/failed` and `/conflict` (save states);
  - `/settings/tags` (one tag library: search with count, pick one, required, scope "Same as category", archive warning naming linked rules);
  - `/decisions` (the eleven choices below, each linked to where it shows).
- **Rules editor:**
  - compact rows that read as a list and edit in place;
  - Escape cancels, Enter adds the next rule (empty; left empty, it disappears);
  - kind chip (Hard rule neutral with a lock; crimson stays for real rule breaks);
  - applies-to and Mistakes tag shown only when not the default, changed from the row menu;
  - Kept and Cost of missing per rule (sample, fixture month);
  - one sticky bar with the save status, pass mark and a named Undo;
  - focus moves to the next rule after an archive;
  - drag and Alt+arrow reorder with plain-language announcements.
- **Data** (`apps/web/src/lab/next-models-data.ts`): each fixture trade is graded once against its template and keeps a `GradeSnapshot`; every figure reads the snapshots by rule id, so editing a model never changes a past grade and an archived rule keeps its figures (tested). Section pass rates are passed ÷ decided.
- **Store** (`next-models-store.ts`): core `applyOp` / `invertOp`, named Undo, discard of an empty new rule, template copies widen their tag scopes.
- **Reviews:** ui-reviewer (density, sticky bar, neutral hard rule, figure columns, menus), ux-reviewer (Escape, empty new rules, focus and named Undo, pass mark, switch names, drag announcements) and rules-auditor (snapshots, section denominator, rounding and wording of the rule cost) findings fixed.
- **Not done (minor, from the reviews):**
  - the tag library has no Undo or save status yet;
  - a rule can't be dragged to another group (use the row menu);
  - a new model doesn't focus its name;
  - the lab sidebar's Models link still opens `/lab/strategies` (fixed in 3R-i-c);
  - Discipline for a model with no graded section shows "—" (choice 10 below);
  - an intermittent colour-contrast failure in the existing Dashboard axe test under full parallel e2e (not reproduced alone).
- **Also:** the `ux-reviewer` subagent didn't load in this session (its file exists in `.claude/agents/`). The review ran by following its definition.

- **Checkpoint A approved by Ikram (25 Nov)** on the PR #29 preview.

### 3R-i-c (25 Nov, branch `phase-3r-i-live`)
- **Decided (Ikram):** Restore my setup is the **London/NY FX setup**, offered to every user on the empty Models page and in New model. It adds the three models and the tag library now; 3R-ii-a adds the risk and session settings (with the 0.5% discretion cap) to the same setup.
- **0015** follows the schema above, with these changes:
  - its functions are `security definer` (tables select-only for users), not invoker;
  - `create_model` takes the template payload from core `templatePayload`;
  - `apply_setup` uses ids made from the user and template key, so it is idempotent;
  - categories and tags carry `no_model`;
  - only an archived model can be deleted;
  - archiving a linked Mistakes tag is allowed (the app warns), and narrowing a tag's scope under a rule that adds it is refused.
- Built as listed in the handoff ("Done on 25 Nov (3R-i-c so far)").
- **Behaviour to know:**
  - Undo of a create archives the new row (a create is idempotent, so there is no Redo of it);
  - a setup adds only the models you don't already have active, and New model hides it once you have them all;
  - a duplicate is named "<name> (copy)" and a second model from a template "<name> (2)".
  - The lab widens a template tag's scope only while it still lists the template's models; 0015 widens any scoped one (lab only, no effect on grades).
- **From the ux-reviewer, fixed:**
  - a new rule is sent once it has text, because 0015 refuses an empty one. Before this fix, Add rule would have stopped the queue in the app;
  - edits the database would refuse are not made. This covers a taken model name, a duplicate tag, narrowing a Mistakes tag under a rule, an archived model and a conflict. The status line says why;
  - an archived model's rules are read only, with Restore to edit; after a conflict the editor is read only until reload;
  - a model's own tabs pass the leave guard. Another link waits up to 4 s for a save, and asks only when something didn't save (a conflict counts);
  - an invalid minimum reward says so and goes back;
  - Ctrl+Z in the tag library.
- **Left from the reviews (minor):**
  - at 1024px with the sidebar open, the rules grid squeezes the "Applies to · tag" column;
  - focus is lost after:
    - Escape or Tab on an empty new rule;
    - archiving a group or model;
    - delete;
    - the last Undo;
  - a blank model doesn't focus its name;
  - the list's New model and Duplicate show no busy state;
  - Escape doesn't cancel the rule detail field;
  - the setup lands on SLQ's rules without saying the three models were added;
  - the tag Used column has no header;
  - in the Archived view, the "Drag to reorder" hint still shows;
  - the lab headline cards are static;
  - the tab title keeps the old name until reload;
  - hyphens look wide because `tabular-nums` is set on the whole body (pre-existing);
  - the archived list and the Delete dialog have no lab capture.

### For Ikram at the 3R-i-b checkpoint (choices the docs don't decide)
**Decided by Ikram (25 Nov): all eleven kept as built** (as described under each item below and on `/lab/next/decisions`, removed in 3R-i-c). Any can be changed later in the app.

1. **`discretion` tag placement:** its own "Discretion" category (built), or back in Setups (then Setups can't be pick-one beside a model's setup tag). And is a tag still wanted now that discretion is a trade flag?
2. **"SLQ trend" and "SLQ context":** new category names for `pro trend` / `counter trend` (pick one, required) and `pd swept` (optional). playbook §8 keeps them in Setups as "context tags".
3. **Pick-one on Trend, Premium/Discount, Point of Interest and News:** not set today, so `premium` and `discount` can both be tagged. Make them pick-one?
4. **Conditional rules:** "V2: M5 manipulation…", "London: profit plan…", "NY: fixed 2R." and "M1 BOS only after a CHoCH…" apply only to some trades and are marked "na" by hand. Add a detail such as "Variation 2 only"?
5. **Pass mark as a fraction (0.8):** with a section all "na", 3 of 4 is a rule break and 4 of 4 is A+. Keep, or keep a fixed "4 of 5"?
6. **Mistakes tags on Check rules:** link `limit-order` → `market chased`, `no-early-exit` → `pre-target exit`, `no-be-before-target` → `premature breakeven`, `unobstructed-2r` / `five-r` → `counter htf fade`? Today only the three hard rules add a tag.
7. **Reworded rules:**
   - "Not a dual sweep of the reference range." (from "Dual sweep = fail.")
   - "Trigger matches the logged model."
   - the three A+ notes with their profile anchors.
   Also: add the playbook exceptions as details (SLQ: the Option 2 runner may go to BE after the 4R partial, playbook §5; SMC: trail only after the 5R partial, playbook §6)?
8. **Check rules in an ungraded group** (when the model has graded sections) don't count toward the score but keep the verdict "open" until ticked. Keep, or warn in the editor?
9. **"≤ 1% risk."** is fixed template text, while risk % becomes a setting in 3R-ii-a. Keep it, or point the rule at the setting?
10. **Discipline for a model with no graded sections:** show "—" with a note (built), or rules met ÷ applicable?
11. **Rule cost** (feature-parity "Rule cost"): approve the formula (missed average − kept average, × misses) and the wording "Outperformed when missed".

### Carried into 3R-i-b (from the 3R-0b ui-review)
- The Models detail header repeats "Models" and the model name within about 100px (h1, crumb row, card title), now that both titles are Inter. Rebuild it with the new Models pages: put "Models ›" in the PageHeader breadcrumb, or make the h1 the model's name.

### Notes from Ikram (25 Nov, for 3R-i-c)
- **Restore my setup** (since 3R-i-c the **London/NY FX setup** (3 models + tags), offered to everyone on the empty Models page and in New model (decided 25 Nov, 3R-i-c); its risk and session settings join it in 3R-ii-a) seeds SLQ, Traditional SMC and SMC 2.0, his tags (incl. `discretion`), and his risk and session settings, with the 0.5% discretion risk cap (risk_management §1). *(The first note said "his Discretion model rules"; corrected 25 Nov: discretion is a trade flag.)*
- **Archiving a Mistakes tag** in `/settings/tags` warns when an active model rule links to it, names those rules, and asks before archiving.

## Risks
| Risk | Mitigation |
|---|---|
| The prod swap drops seeded rows | Pre-flight export. Staging first, with `models_rls.sql`, `accounts_rls.sql`, allowlist checks and db-security-auditor. Prod only on Ikram's go-ahead, then merge straight away; only /models and /settings/tags break in between, for one user. |
| Templates invent rules | `src` on every rule, the clause test, Ikram approves at i-b. |
| Ikram's values reach new users | No default parameters; the guard test; opt-in seeding. |
| e2e churn and changes to approved screens | Delete `lab-models.spec.ts`; rewrite `lab-app-models` and `lab-settings`; add autosave, Undo and conflict tests (done in 3R-i-c: `lab-models.spec.ts` rewritten on the new routes, `lab-app-models` and `lab-next-models` deleted, the tag tests moved out of `lab-settings`). Re-capture the changed screens and re-approve them. |
| Subagents enforce the old rules | Update in 3R-0a: `rules-auditor` (docs = templates only; graded sections, hard rules, snapshots), `docs-sync-auditor` (new precedence, no `*_VERSION` checks), `db-security-auditor` (rev concurrency, `security definer` RPCs with their own caller check, scope foreign keys), `ux-reviewer` and `ui-reviewer` (autosave and Undo; desktop only until the mobile phase), `server-code-reviewer` (no template imports, op parsing). CLAUDE.md commands: `models_rls.sql` and `settings_rls.sql` replace `strategies_rls.sql`. |

## Verification
1. **Vitest:**
   - `gradeScore` and `verdictOf` across every applies-to and the pass mark, and a discretionary trade gets "Discretionary", never "Rule break";
   - Info excluded; a hard rule in a section;
   - the `applyOps` / `invertOp` round-trip;
   - the template clause test;
   - fixture figures unchanged;
   - sessions and news with Ikram's template give today's outputs, and a second zone works;
   - buffers; the guard test.
2. **SQL on staging** (each ends in `ALL_CHECKS_PASSED`):
   - `models_rls.sql`: second-user isolation, stale rev refused, tag on an Info rule refused, template RPC idempotent;
   - `settings_rls.sql` (3R-ii-a);
   - `accounts_rls.sql` extended to cover blueprints and promote.
3. **Each PR:** `pnpm typecheck`, `lint`, `test`, `build` and `e2e`, plus `pnpm screens`, then ui-reviewer → ux-reviewer, rules-auditor (core), db-security-auditor (migrations), server-code-reviewer (actions) and docs-sync-auditor (docs).
4. **Ikram on the staging preview:**
   - Restore my setup;
   - create a model from a template;
   - reword a rule, reload, Undo;
   - archive and restore;
   - add an account from a blueprint, promote it, check the buffers.

## 3R-0a checklist (branch `phase-3r-decisions`)
- [x] Write this spec to `docs/phases/phase-3r.md`.
- [x] Update master-plan §4–§5 and the handoff Next actions.
- [x] Fix B1 (`lib/models/tabs.ts`) and B2 (titles on the Accounts, Add account, account and Trading pages).
- [x] Update the 6 agent files. The CLAUDE.md commands change in 3R-i-c, when `models_rls.sql` and `settings_rls.sql` exist.
- [x] Run `pnpm typecheck`, `lint`, `test` (522 passed) and `build`, then docs-sync-auditor (findings fixed).
- [x] Ask Ikram before committing and opening the PR.
