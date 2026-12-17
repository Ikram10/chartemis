# Premium overhaul: decisions and coordination (17 Dec 2026)

This record sits beside the plan, `docs/design/premium-overhaul.md` (the "Benchmark revision · 17 December 2026", sections A–E, then the original 16 Dec proposal and the §7 response to Neon's audit). It records Ikram's decisions of 17 Dec 2026 and how the work is split. **It changes nothing in the plan's text, so its history is kept as written.** Where the two differ, this record wins.

Status: Ikram approved the coordinated approach (17 Dec). **No production deployment or live design rollout is approved.** Lab work and Wave 1 correctness PRs may proceed. Each PR still needs Ikram's merge.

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
