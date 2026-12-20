# Premium overhaul: decisions and coordination (17 Dec 2026)

> **Workflow update, 20 Dec 2026.** Follow [AGENTS.md §1](../../AGENTS.md#1-who-does-what) for current owners, reviewers, branches and ports. Earlier assignments below are historical. Product decisions and approval gates are unchanged.

This record sits beside the plan, `docs/design/premium-overhaul.md` (the "Benchmark revision · 17 December 2026", sections A–E, then the original 16 Dec proposal and the §7 response to Neon's audit). It records Ikram's decisions of 17 Dec 2026 and how the work is split. **It changes nothing in the plan's text, so its history is kept as written.** Where the two differ, this record wins.

Status: Ikram approved the coordinated approach (17 Dec). **No production deployment or live design rollout is approved.** Lab work and Wave 1 correctness PRs may proceed. Each PR still needs Ikram's merge.

**Update, 17 Dec 2026 (later):** Ikram selected **Variant C** from the V0 comparison (#215). See section 8 for what that approves and what it does not. Sections 1–7 are kept as written.

## 1. Roles (Ikram, 17 Dec 2026)

| Agent | Owns | Branch · port |
|---|---|---|
| Claude Code | Architecture, correctness, trading maths, backend, approved live wiring, `docs/00-handoff.md` | `claude/*` · 3003 |
| Codex | Approved premium design in the fixture lab: design-system prototypes, component styling, responsive layouts, screen redesigns | `codex/*` · 3002 |
| Neon | Visual review | review only |

Claude and Codex review each other's PRs independently (AGENTS.md §1). Only Ikram merges, approves designs and runs deployments. To be recorded on GitHub by Ikram with `APPROVED-BY-IKRAM:` on the overhaul's tracking issue.

## 2. Design decisions (Ikram, 17 Dec 2026)

| # | Decision |
|---|---|
| P1 | **Marble keeps ink primary and moonlight focus** as the default. Variant C carries a switch to show the brass treatment for comparison only. |
| P2 | Variant C keeps Codex's typography, control sizes and **12px card radius**. They are deliberate alternatives to recorded decisions (Q-E titles 24/30, the four figure sizes, 16px panels) and are judged visually. Nothing changes outside the lab until Ikram picks a direction. |
| P3 | The Dashboard keeps its **five current metrics**: Net R, Trade win %, Profit factor, Expectancy, Avg win / avg loss (`components/dashboard/live-kpis.tsx` `KPI_LABELS`). Day win % left the row earlier; only an old comment still names it. *Correction to Claude's X3, which read the spec, not the code.* |
| P4 | The **profit-factor balance beam** stays in A and B. C shows comparison bars as the alternative. |
| P5 | Today and Grade are **already in the sidebar** with their live routes (`components/shell/sidebar.tsx`). No new navigation work. *Correction to Claude's X5.* |
| P6 | Moving the account picker, restructuring the Notebook, focus mode, restructuring Reports and any new analytical function each get **their own scoped ticket**, apart from visual work. |

## 3. Correctness decisions (Ikram, 17 Dec 2026)

**D7: low sample.** Keep today's policy: figures under 10 qualifying trades stay neutral (greyed) with their sample count, and keep their visible sign. PR 1 does not change it. (Replaces the plan's D7.)

**D4: likely-moved stop.** Go ahead with the revised proposal as a **review-only heuristic**, with these safeguards:
- use the risk settings in force at the trade's time where they are known;
- allow for the discretionary cap and the drawdown cut;
- treat Risk per trade as a maximum, never a minimum: a small risk is a reason to ask, not proof of a moved stop;
- never replace a stop automatically and never leave a trade out of figures silently;
- no single one-pip fallback across unrelated instruments;
- keep the original imported values and their provenance (`stop_source`);
- preview every bulk correction before it is saved;
- saved grades never change;
- say plainly how figures will be recalculated before a correction is saved.

**D10: loading.** A 300 ms threshold before the full-route loader, after the duplicate journal and settings reads are removed. Shaped skeletons for local loading; keep the data already shown while filters refresh where that makes sense; respect reduced motion.

Still open from the plan: D3 (explicit Save), D5 (target ring), D6 (queue), D9 (Q78 on Trades).

## 4. Order of work

| Wave | Item | Owner | Branch | Waits on |
|---|---|---|---|---|
| 1 | PR 1 R formatting and chart axes | Claude | `claude/r-format` | — |
| 1 | PR 2 moved stops (D4 as above) | Claude | `claude/moved-stop-r` | PR 1 |
| 1 | PR 2b grading and Today bugs (N2, N3, N1) | Claude | `claude/grade-today-bugs` | — |
| 1 | PR 2c loading (D10) | Claude | `claude/loading` | — |
| V0 | Dashboard comparison A / B / C (lab) | Codex | `codex/premium-dashboard-compare` | — (runs beside PR 1) |
| V1–V5 | Tokens, type and controls, shell, interaction, charts | Codex | `codex/premium-*` | Ikram's pick at V0; charts after PR 1 |
| S1–S6 | Screens: Dashboard, Trades Week, Notebook, Settings Risk, Reports Performance, then the rest | Codex lab, Claude live | per screen | V1–V3 |

The original PRs 3–12 map onto V1–V5 and S1–S6 as in the plan's section E.2–E.3.

## 5. One writer per shared file during the overhaul

| File or path | Writer |
|---|---|
| `lib/format.ts`, `components/r-value.tsx`, `components/charts/chart-theme.ts` | Claude (PR 1). Codex's chart styling starts after PR 1 merges. |
| `packages/core/**`, `supabase/**`, server actions, loaders, `lib/trades/live-gate.test.ts` | Claude |
| `components/grading/grade-panel.tsx`, `grade-frame.tsx` | Claude until PR 2b merges, then Codex for visual work |
| `apps/web/src/app/globals.css`, `docs/design/tokens.json`, `components/ui/*` | Codex |
| `components/shell/*` | Codex (lab); Claude for live account selection |
| `components/dashboard/*`, `trades/*`, `notebook/*`, `reports/*` layout | Codex, after any Claude PR already touching them lands |
| `design/screens/` | Each PR commits only its own routes; Codex owns any bulk refresh |
| `docs/00-handoff.md` | Claude only; Codex adds a "Handoff note" to each PR |

## 6. Ticket V0, copyable

```text
TICKET V0 · Dashboard comparison A / B / C · lab only
Owner: Codex · Reviewer: Claude Code (technical), Neon (visual) · Approver: Ikram
Branch: codex/premium-dashboard-compare from a fresh origin/main · dev port 3002
Read first: AGENTS.md, CLAUDE.md, apps/web/AGENTS.md (Next.js 16), docs/design/design-direction.md,
docs/design/premium-overhaul.md (Benchmark revision, sections A–E) and
docs/design/premium-overhaul-decisions.md (Ikram's decisions of 17 Dec, which win where they differ).

GOAL
Three Dashboards on identical fixture data, so Ikram can choose a direction:
  A = current Chartemis, exactly as /lab/dashboard renders today
  B = the original compact proposal (plan §3: hairline card edge, §3.1 surfaces, 28px desktop controls, 13px body)
  C = the revised benchmark direction (Benchmark revision A, B, C, D.1 and D.2)
Isolated from live pages: nothing outside /lab/premium/** may look or behave differently.

ROUTES
  /lab/premium/dashboard?variant=a|b|c   (default a)
  /lab/premium/dashboard?variant=c&marble=brass   (Marble primary and focus in brass, comparison only)
Theme comes from the existing theme toggle; Midnight and Marble both required.

PERMITTED FILES (create or edit only these)
  apps/web/src/app/lab/premium/**                 new route(s) and page
  apps/web/src/lab/premium/**                     new variant components, variant CSS module(s), tests
  apps/web/src/lab/routes.ts                      add the new routes only (append entries)
  apps/web/e2e/lab-premium-dashboard.spec.ts      new
  design/screens/premium-dashboard-*              new captures only
Read-only for this ticket (import freely, never edit): components/dashboard/*, components/charts/*,
components/ui/*, components/shell/*, components/r-value.tsx, lib/format.ts, app/globals.css,
docs/design/tokens.json, lab/dashboard-data.ts, lab/fixtures.ts, every file under packages/ and supabase/.
If B or C cannot be reached without editing a read-only file, stop and message Claude with the file and
the reason before editing it. Expected answer for ui/* sizes: wrap or re-style inside lab/premium/, or
add an optional className path, never a change to a default.

SHARED-FILE OWNERSHIP DURING THIS TICKET
  Claude is editing lib/format.ts, components/r-value.tsx, components/charts/chart-theme.ts and R display
  call sites on claude/r-format at the same time. Do not touch them. A and B use the beam and charts as
  they are; C's comparison bars and chart styling are built inside lab/premium/.
  globals.css, tokens.json and components/ui/* belong to Codex later (V1, V2), not in this ticket.
  Variant tokens live in a lab-only stylesheet scoped under [data-premium="b"] / [data-premium="c"]
  wrappers inside /lab/premium, overriding --ct-* custom properties there only.

CONTENT RULES (all variants)
  - The five KPIs: Net R, Trade win %, Profit factor, Expectancy, Avg win / avg loss.
  - Profit factor: balance beam in A and B; comparison bars in C.
  - Keep the Progress card. Keep the brass cumulative R line with its arrowhead, brass only there and on the
    active nav edge (C may show the brass Marble primary only behind &marble=brass).
  - Figures from the fixture month through the existing builders; never hand-typed numbers.
  - Net R after commission and swap, ±0.1R breakeven, "No R" for trades with no stop (never 0R),
    trade counts on figures, low-sample figures greyed with their count and visible sign (D7 unchanged).
  - No backtest data. Tokens only, no raw hex in components. Cinzel only in the wordmark. Plain labels.
    No visible keyboard hints. No TradeZella, FTMO or Alpha Capital assets or copy.

ACCEPTANCE
  1. Captures at 1440×900 of A, B and C in Midnight and Marble (6), plus C with &marble=brass in Marble,
     named by the existing screen generator (apps/web/screens/capture.spec.ts derives the name from
     the URL): premium-dashboard-variant-a, -variant-b, -variant-c and -variant-c-marble-brass, each
     __midnight and __marble. The Midnight capture of the brass URL is kept to show the Marble switch
     has no effect in Midnight.
  2. A is visually identical to /lab/dashboard at 1440 in both themes (same components, same data).
  3. Every existing route's capture is unchanged by this branch (run pnpm screens and diff;
     anti-aliasing only). git diff --name-only main...HEAD lists only permitted files.
  4. No horizontal overflow at 1440 in any variant (scrollWidth <= clientWidth); no clipped KPI text.
  5. Focus visible on every control; keyboard order matches visual order; reduced motion removes the
     hunt line draw-in.
  6. Text contrast >= 4.5:1 and essential graphics and focus >= 3:1 in B and C, asserted with
     lab/contrast.ts in a unit test under lab/premium/.
  7. /lab/premium/** is not-found on production, like the rest of /lab.

TESTS
  pnpm typecheck · pnpm lint · pnpm test · pnpm build
  e2e/lab-premium-dashboard.spec.ts: each variant renders its five KPI labels, the Progress card and the
  cumulative R chart; data-premium attribute set for b and c; no overflow at 1440; &marble=brass only
  affects variant c.
  The affected existing e2e (lab-dashboard.spec.ts, mobile.spec.ts) still pass unchanged.
  ui-reviewer on the new captures.

DEPENDENCIES
  None to start. Runs in parallel with Claude's PR 1. If PR 1 merges first, rebase: A must then match
  the new /lab/dashboard.

PR DESCRIPTION MUST SAY
  What changed; what was checked (commands and results); the captures; which recorded decisions C
  departs from (titles 24/30, figure sizes 40/28/20/13, 16px panels, the beam); what is left;
  questions for Ikram; a "Handoff note" for Claude. Do not write APPROVED-BY-IKRAM.

AFTER IKRAM PICKS A DIRECTION
  Validate the chosen variant at 1920×1080, 2560×1440 and 375×812 in both themes in a follow-up ticket,
  then V1 tokens and V2 controls as separate PRs.
```

## 7. Follow-up tickets named, not yet scoped

- Account picker in the top bar (live selection: Claude; lab: Codex).
- Notebook tree, focus mode and reusable sections.
- Reports tabs and the Performance prototype, with every existing report URL kept.
- D3 explicit Save, if approved.
- G5 `undo_import` restoring the stop source (migration 0041, only on Ikram's go-ahead).

## 8. Selected direction: Variant C (Ikram, 17 Dec 2026)

Ikram chose Variant C of the V0 comparison (#215, `/lab/premium/dashboard?variant=c`) as the foundation of the overhaul.

### 8.1 What is and isn't approved

| Tier | Status | Covers |
|---|---|---|
| **Approved design direction** | Approved 17 Dec | The values in 8.2 as the target for every screen, in both themes |
| **Approved lab implementation** | Approved once #215 merges | `/lab/premium/dashboard` (A, B, C) as a decision artefact only. Its `preview.css` selectors are **not** promoted; each value is re-built as a semantic token or foundation in V1–V3 |
| **Future live implementation** | **Not approved** | Any change a signed-in user sees. Each step (V1 tokens, V2 type and controls, V3 shell, each screen) is previewed in the lab first and needs Ikram's separate approval before its live default changes (8.4) |

### 8.2 Selected values

| Area | Selected |
|---|---|
| Midnight palette | Revised navy: background #0A0F1A, surface #131B2A, raised #1B2537, border #334158, hairline #253044, foreground #F1F5FA, muted #A4B0C3, primary, brass and focus #DDBB76, laurel #47C99A, terracotta #F17F75, crimson #F28AB3, ochre #E9A23B, moonlight #97B8FF (plan section A) |
| Marble palette | **Ink primary #0F1626 and moonlight focus**; background #F2F4F7, surface #FFFFFF, raised #F8FAFC, border #CCD4DF, hairline #E1E6ED, foreground #142033, muted #59677B, brass #89631F (hunt line and active nav edge only), laurel #087653, terracotta #B33E37, crimson #A52050, ochre #945700, moonlight #365EB5. The brass Marble primary stays an experiment in V0 only |
| Profit factor | **The balance beam** (selected over the comparison bars, which are dropped) |
| Type | Page titles 26/34 · KPI figures 30/36 · the one hero figure 40/48 · navigation and standard interface text 14/20 · labels and table headings 13/18 |
| Shape | Cards 12px radius, 20px padding, a 1px hairline edge where depth alone loses it; revised card and popover shadows (plan section A) |
| Shell | Sidebar 248px expanded, 68px collapsed; desktop header 64px (56px on a phone) |
| Dashboard | Desktop KPI cards about 144px tall; analytical content capped at 2000px; four tracks once the usable width reaches 1600px; at 375px stacked full-width KPI cards, the Today panel reflowed, 12px gaps |
| Kept | The Progress card, the brass cumulative R curve with its arrowhead, the five KPIs (Net R, Trade win %, Profit factor, Expectancy, Avg win / avg loss) |

One gap to settle in V1: in the V0 Marble preview, focus (`ring`) is #2F58B8 while moonlight is #365EB5. The decision is "moonlight focus", so V1 sets `ring` to the moonlight token in Marble and checks it at 3:1.

### 8.3 Recorded decisions this supersedes, to update when each part goes live

These stay as written until the matching live change is approved, then the PR that ships it updates them (Codex for design docs, Claude for the handoff).

| Doc | Line today | Becomes | With |
|---|---|---|---|
| `master-plan.md` §3 | Midnight Brass token table (4 Dec; Marble stone 7 Dec) | The 8.2 palettes, plus `hairline` and `control-border` rows | V1 |
| `docs/design/tokens.json` | Midnight Brass values | The 8.2 palettes | V1 |
| `design-direction.md` §1 | "Cards sit on surface elevation, not borders" | Elevation plus a 1px hairline where depth alone loses the edge (D1) | V1 |
| `design-direction.md` §5.1 | Midnight Brass, flat backgrounds; "Primary: brass on Midnight, ink on Marble; focus brass on Midnight, moonlight on Marble" | Revised navy values; the primary and focus rule is unchanged | V1 |
| `design-direction.md` §5.2 | Page titles 24/30 (Q-E); hero 40; KPI 28; figure 20; tables 13: "four figure sizes"; labels 12 | Titles 26/34; hero 40/48; KPI 30/36; figure 20/28; interface 14/20; labels and table headings 13/18 | V2 |
| `design-direction.md` §5.3 | Radius 16 panels / 12 menus / 8 controls / 6 chips; 40px table rows; 24px gutters | 12px cards; control sizes from plan section B; 44px table rows; 20px gaps; 2000px cap | V2 (radius, controls), S1 (grid) |
| `design-direction.md` §2.1 | Sidebar 240 / 60 rail; 56px top bar | 248 / 68; 64px header (56 on a phone) | V3 |
| `design-direction.md` §2.2 | KPI layout (8 Dec): Net as a tall card 1024–1439, five in a row from 1440 | Five equal cards about 144px tall; two columns with Net spanning both below 1080; one column below 560 | S1 |
| `design-direction.md` §2.2 | Row 1 lists "Day win %" | Expectancy (already true in the code; fix the text) | S1 |

### 8.4 Staged rollout, so the lab approves before production changes

Shared tokens change every live screen at once, so each foundation goes in two steps:

1. **Behind a lab switch.** The new values live under `[data-design="premium"]` on `<html>`, set only by a switch in the lab (kept in this browser). Without the attribute every page, live and lab, renders exactly as today. The whole lab can then be captured with the switch on and reviewed by Neon and Ikram.
2. **Flip the default**, a small separate PR, only on Ikram's explicit approval: the premium values become the defaults and the old values are removed. That is the first live change, and Claude checks it on the live routes before merge.

V1 (colour), V2 (type and controls) and V3 (shell) each follow these two steps. Screens (S1 onward) build on the switched-on foundations in the lab first.

## 9. Ticket V1, copyable

```text
TICKET V1 · Semantic colour tokens and surfaces (Variant C) · lab-switched, no live change
Owner: Codex · Reviewer: Claude Code (technical), Neon (visual) · Approver: Ikram
Branch: codex/premium-tokens from a fresh origin/main · dev port 3002
Read first: AGENTS.md, CLAUDE.md, apps/web/AGENTS.md, docs/design/design-direction.md (§1, §5.1),
docs/master-plan.md §3, docs/design/premium-overhaul.md (section A) and
docs/design/premium-overhaul-decisions.md sections 8–9 (Ikram's selection wins).

GOAL
Turn Variant C's colours and surfaces into the design system's semantic tokens, switched on only
in the lab, with a specimen and tests, so Ikram can approve them across every lab screen before
any live screen changes. Do not copy V0's preview.css selectors: extract the values.

SCOPE
 1. Midnight and Marble semantic colour tokens (section 8.2 values).
 2. Background, surface (card) and raised.
 3. New tokens: --ct-hairline (card and divider edge), --ct-control-border (input outline,
    ≥3:1 on background, surface and raised), alongside the existing --ct-border.
 4. --ct-shadow-card and --ct-shadow-pop per theme (plan section A), and the card edge:
    card-surface gains the hairline edge and the new shadow under the switch only.
 5. State tokens: --ct-state-hover, --ct-state-selected, --ct-nav-active (primary tint per theme)
    and the focus ring. Marble: ring = moonlight (see 8.2's gap); primary stays ink.
 6. Laurel, terracotta, ochre, crimson, moonlight (execution stars) and brass with section 8.2 values.
    Brass stays limited to the hunt line and the active nav edge.
 7. Contrast verified for every text and essential-graphic token on background, surface and raised,
    and primary-foreground on primary, in both themes, at 4.5:1 for text and 3:1 for graphics,
    control-border and focus.
 8. Colour-blind overrides (--ct-laurel-cb, --ct-terracotta-cb with [data-pnl="cb"]): premium
    values for both themes, same contrast rules.
 9. A specimen in /lab/system (or /lab/system/tokens) showing every token and treatment in both
    themes: surfaces, edges, shadows, states (hover, selected, focus, disabled), signed results,
    warning (foreground text with an ochre ⚠), rule break, execution stars, colour-blind pair.
10. Regression protection: with the switch off, every existing route's capture is unchanged.

HOW THE SWITCH WORKS
 - Premium values sit in globals.css under [data-design="premium"][data-theme="midnight"] and
   [data-design="premium"][data-theme="marble"] (and the cb block). :root / [data-theme] defaults
   keep today's values, so live screens are untouched.
 - New token names that don't exist yet (hairline, control-border, shadows, states) get default
   values equal to what each component uses today, so introducing a name changes nothing.
 - A lab-only switch sets data-design="premium" on <html> (kept in localStorage, read before paint
   like the theme, never on non-lab routes) and accepts ?design=premium for captures.

PERMITTED FILES
  apps/web/src/app/globals.css          token blocks and card-surface edge/shadow under the switch;
                                          new token names with today's values as defaults
  docs/design/tokens.json                add a "premium" set beside the current values
  apps/web/src/lab/tokens.ts             read the premium set (if tokens.json is read here)
  apps/web/src/app/tokens.test.ts        extend: premium set, both themes, every pair in scope 7–8
  apps/web/src/app/lab/layout.tsx        mount the lab-only switch (no other change)
  apps/web/src/lab/design-switch.tsx     new
  apps/web/src/app/lab/system/**         the specimen
  apps/web/src/lab/routes.ts             append specimen routes, and ?design=premium variants of
                                          the key routes (Dashboard, Trades week, Notebook, Settings
                                          Risk, Reports performance) for captures
  apps/web/e2e/lab-premium-tokens.spec.ts   new
  design/screens/<new routes only>
READ-ONLY (do not edit)
  components/** (V2 owns ui/*, V3 owns shell/*; screens come later), lib/**, packages/**, supabase/**,
  apps/web/src/lab/premium/** (V0 stays as the decision artefact), docs/master-plan.md,
  docs/design/design-direction.md (their lines change in the flip PR, section 8.3),
  docs/00-handoff.md (Claude only; put a Handoff note in the PR).
  If a token can't be expressed without editing a component, stop and message Claude with the file.

OWNERSHIP AND COLLISION RISKS
  globals.css and tokens.json: Codex owns them for V1; Claude stays out until V1 merges.
  Claude's Wave 1 PRs (moved stops, grading/Today bugs, loading) touch components and lib, not
  tokens; PR 2c adds a skeleton fill and will consume a token V1 defines, so V1 names a
  --ct-skeleton token (default = today's value, Marble premium ≥3:1 on white).
  design/screens: commit only new captures; no bulk refresh in this PR.

ACCEPTANCE
  - Switch off: `pnpm screens` shows no change to any existing capture beyond anti-aliasing and
    the live clock; git diff --name-only main...HEAD lists only permitted files.
  - Switch on: specimen and the five key routes captured at 1440×900 in both themes; values match
    section 8.2; no raw hex in any component (tokens only).
  - Every contrast pair in scope 7–8 asserted in tokens.test.ts and passing.
  - Brass appears only on the hunt line and the active nav edge with the switch on.
  - The switch never sets the attribute outside /lab (asserted in e2e), and /lab is still
    not-found on production.
  - Reduced motion, focus visibility and colour-blind mode work with the switch on.

TESTS
  pnpm typecheck · pnpm lint · pnpm test (tokens.test.ts) · pnpm build
  e2e/lab-premium-tokens.spec.ts: switch on/off sets and clears the attribute; persists across
  navigation; absent on a non-lab route; computed --ct-surface / --ct-hairline / --ct-ring differ
  only with the switch on; specimen renders every token.
  Existing e2e unchanged and passing (lab-dashboard, lab-system, mobile, motion).
  pnpm screens (switch off) to prove no regression; captures of the switched routes.

VISUAL REVIEW
  ui-reviewer on the specimen and switched captures; Neon's visual review in both themes;
  Claude's technical review (scoping, defaults, no leakage, contrast test). Ikram approves.

DEPENDENCIES
  #215 merged (V0 is the reference). No dependency on Claude's PR 2 / 2b / 2c.

HANDOFF
  PR description: what changed; what was checked (commands and results); the captures; which
  decisions in section 8.3 change at the flip; what is left; questions for Ikram; a Handoff note
  for Claude. Do not write APPROVED-BY-IKRAM. The flip to live defaults is a separate PR after
  Ikram approves V1 in the lab.
```

## 10. Claude's parallel work

| PR | Branch | Starts | Notes |
|---|---|---|---|
| 2b grading and Today bugs (N2 Enter saves from any button, N3 Today reload keeps a stale rev, N1 queue overflow at 375) | `claude/grade-today-bugs` | now | `grade-panel.tsx` and `grade-frame.tsx` are Claude's until it merges |
| 2 moved stops (D4 with the section 3 safeguards) | `claude/moved-stop-r` | after 2b | core heuristic, import preview, trade page stop row, Trades summary and filter; consumes no new tokens |
| 2c loading (D10) | `claude/loading` | after V1 names `--ct-skeleton`, or with today's fill | duplicate journal and settings reads first, then the 300 ms loader |

