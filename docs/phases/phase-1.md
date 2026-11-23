# Phase 1 — Foundation + Design Lab (draft v2 for plan-mode review)

Goal: a running, deployed app shell with Google sign-in, and a `/lab` that shows every V1 screen in the new design with fixture data. Gate D (design approval) happens here.

Status: **1A approved 15 Nov 2026** (PR #1). **1B approved 16 Nov 2026 and split in two**: 1B-i built (PR #2), 1B-ii built (PR #3), both awaiting Ikram's review. 1C is still draft v2. Layout authority: `docs/design/design-direction.md` v3 and the screenshots in `design/reference/tradezella/`.

## 1A — Scaffold, auth and core rules (branch `phase-1a-foundation`)

1. **Workspace:** pnpm monorepo, converted in place from npm: `apps/web`, `packages/core`, `supabase/`. `legacy/` (old Firebase app) stays as reference until 1C ends and is outside the workspace.
2. **`packages/core` aligned with the docs:** rules config and taxonomy re-checked against audit_rubric v3.4, playbook and risk_management v4. Prop-firm limits are not rules (per-account data, Phase 2). The three mistake tags `wrong trigger`, `dual sweep violation`, `no dxy confirmation` are active (Ikram, 15 Nov).
3. **Core rules the lab depends on** (pure functions in `packages/core/src/trade`, unit-tested):
   - `computeR`: net P&L ÷ trade risk, net = gross − commission − swap; returns `no-stop` or `invalid-stop` instead of a blank. Commission is passed as a positive cost; a negative value throws.
   - `validateStop`: rejects a stop equal to entry or on the profit side.
   - `isBreakeven`: `|R| ≤ threshold`, boundary included, default 0.1, threshold per account.
   - `deriveWindow` and `deriveSession`: hourly labels from `audit_rubric.md` §4, shifted one hour earlier in DST-mismatch weeks; `london` / `new york`; `null` outside every window.
   - `checkExcursion`: for a long, MFE ≥ exit and MAE ≤ entry (reverse for shorts); returns a data-quality flag.
   - `pipValuePerLotUsd`: $10 for EUR/USD, $10 ÷ rate for USD/CAD (risk_management §1).
   - Test fixtures: the 12 Oct EUR/USD trade gives about 1.76R net; the 19 Nov trade gives +1.95R.
   - `reconcileRunningPnl` is **deferred to the Phase 4 spec** (no price data, no tolerance defined).
4. **`apps/web`:** Next.js 16 App Router (Cache Components on, request proxy in `src/proxy.ts`), TypeScript strict, Tailwind v4, shadcn/ui (Base UI) + Lucide. Components live in `apps/web/src/components`; there is no `packages/ui`.
5. **Tokens, themes, fonts:** `globals.css` holds every `tokens.json` colour, radius and shadow as `--ct-*` variables under `[data-theme="midnight"]` (default) and `[data-theme="marble"]`; a Vitest test fails if they drift from `docs/design/tokens.json`. `next-themes` switches the attribute. `next/font`: Cinzel 600, Inter, JetBrains Mono.
6. **Supabase + auth:** migration `0001_allowlist.sql` = `allowlist(email)` + RLS (read own row only, no API writes) + a before-user-created hook that refuses sign-ups not on the allowlist. `allowlist` is the one table without `user_id`, because it is read before a user exists. Routes: `/sign-in`, `/auth/callback`, `/auth/refused`, `/` (placeholder until the 1C shell). The proxy only refreshes the session and turns signed-out visitors away; the allowlist is re-checked on the server (`requireUser`).
7. **CI (GitHub Actions):** typecheck, lint, Vitest, build, Playwright smoke (redirect to sign-in, refused message, theme switch, fonts). Google OAuth itself is tested by hand.
8. **Vercel:** Root Directory `apps/web`; Preview → `chartemis-staging`, Production → `chartemis-prod`.

**Exit:** sign in with Ikram's Google account on the Vercel URL; another Google account is refused and gets no `auth.users` row; CI green; core tests green; `rules-auditor` has no open finding that is a code defect.

## 1B — Design system in code

Split into two PRs on 16 Nov 2026. `/lab` is open without sign-in on localhost and Vercel previews only; it returns not-found on production.

### 1B-i — foundations, primitives, components (branch `phase-1b-i-foundations`, PR base `phase-1a-foundation`)
1. **Lab plumbing:** `/lab`, `/lab/system`, the access rule, the fixture month as typed data in USD (`apps/web/src/lab/fixtures.ts`) with a test that reproduces `fixtures.md`.
2. **Foundations:** type utilities for the three voices, card elevation, Midnight background gradient (`#0E1430`) and Marble veining (3%, bronze), motion durations with one reduced-motion switch. Contrast test over every text and data colour on every ground in both themes. ESLint rule against raw colours outside `globals.css`.
3. **Primitives:** shadcn/ui on Base UI — input, select, tabs, tooltip, popover, dialog, dropdown menu, checkbox, switch, toggle group, table, badge, skeleton, separator.
4. **Components:** stat widget, result badge, R value, star rating (five pass/fail stars per `audit_rubric.md` §1, automatic fail as a separate flag), rule-break / automatic-fail / No stop / data-quality flags, tag chip with playbook tooltip, sample-size greying, segmented control, view-mode switch, filter panel, notes toolbar (look only), trade table, month calendar with weekly totals, heat map, empty state, loader, skeletons, cumulative net R chart with the shared chart theme, logo mark.
5. **Checks:** axe scan clean in both themes; keyboard reach, focus rings and widget operation covered in e2e.
6. **References:** `design/reference/tradezella/INDEX.md` maps all 58 screenshots; `ui-reviewer` brief points at it.

**Exit:** Ikram approves foundations, primitives and components on the preview in both themes.

### 1B-ii — charts, glyphs, full system page (base `phase-1b-i-foundations`)
1. **Charts:** semicircle gauge, ring, two-bar, Health radar (six axes from feature-parity; values are placeholders until the Phase 5 formula is settled), Discipline radar (I–V), daily bars, trade-time scatter, drawdown area. The trade-duration scatter is built with the Dashboard screen in 1C (the fixtures carry exit times since 17 Nov).
2. **Glyphs:** laurel, meander, moon phases, column, owl, bow.
3. **Full `/lab/system`** with every section on fixture data.
4. **`pnpm screens`:** Playwright run (`apps/web/screens/capture.spec.ts`) that visits every route in `apps/web/src/lab/routes.ts` in both themes at 1440×900, and saves the full page and each section to `design/screens/`.
5. **Review loop:** `pnpm screens` → `ui-reviewer` → fix blockers and majors → Ikram approves.

**Exit:** ui-reviewer passes `/lab/system` with no blockers; Ikram approves the system page.

## 1C — App shell + lab screens (1C-i shell + Dashboard: branch `phase-1c-i-shell-dashboard`, built 18 Nov 2026; 1C-ii Trade page: branch `phase-1c-ii-trade-page`, built 18 Nov 2026; 1C-iii Trades: branch `phase-1c-iii-trades`, built 18 Nov 2026; 1C-iv Start My Day: branch `phase-1c-iv-start-my-day`, built 18 Nov 2026; 1C-v Reports part one: branch `phase-1c-v-reports`, built 18 Nov 2026; 1C-vi Reports part two: branch `phase-1c-vi-reports-2`, built 19 Nov 2026)
App shell like TradeZella's (design-direction §2.1): top bar, sidebar with Add trade, collapsible icon rail with tooltips, page header with Filters, Date range, Account selector and the view-mode switch. Lab pages use `docs/design/fixtures.md`.

| Route | Screen |
|---|---|
| `/lab/sign-in` | Sign-in (signature moment) |
| `/lab/dashboard` | Dashboard, plus the Filters panel open (`?filters=open`) |
| `/lab/trades/day` · `/week` · `/table` (`?columns=open`) | Trades in its three view modes; week cards carry the week's Discipline score, Mon–Fri |
| `/lab/trade/19-nov` | Trade page, unreviewed: Stats tab, Chart placeholder, Notes tab |
| `/lab/trade/16-nov?tab=strategy` · `?tab=executions&pane=notes` | Trade page, completed review with automatic fail; Strategy tab, Executions tab, review in Notes |
| `/lab/trade/12-oct` | Trade page showing the data-integrity flags (No stop, excursion error) from design-direction §3 |
| `/lab/trade/19-nov?pane=running-pnl` | Running P&L pane |
| `/lab/add-trade` · `/lab/import` | Add trade (executions table) and CSV import flow with preview |
| `/lab/start-my-day/plan` (`?templates=open`, `?import=pending`) · `/review` | Start My Day, two tabs, with news-rule flags on the Plan tab (sample events on Fri 20 Nov) |
| `/lab/notebook` | Notebook, including a trade note and the review template |
| `/lab/reports/performance` · `/overview` · `/tags/<category>` (1C-v) · `/compare` · `/calendar` · `/recaps` (1C-vi) | Reports; Tags shows every category tab, the cross-analysis grid and sample-size greying |
| `/lab/strategies` · `/lab/strategies/core-playbook` | Strategies list and detail (rules, models, rubric, automatic fails, taxonomy, versions) |
| `/lab/progress` | Progress Tracker |
| `/lab/settings/accounts` · `/trading` · `/rules-fees` · `/tags` · `/import-history` | Settings pages (Trading shows ±0.1R breakeven; Rules & Fees shows per-lot commission; Tags shows description and Used count) |
| `/lab/collapsed` | Shell in collapsed rail state |
| `/lab/empty` | Empty states and loading |

Process per screen: build → `pnpm screens` → ui-reviewer → fix blockers and majors → next screen. Order: Dashboard, Trade page (all variants), Trades (Day, Week, Table), Start My Day, Reports, then the rest.

**Exit (Gate D), approved by Ikram on 23 Nov 2026:** Ikram approves every lab screen on the Vercel preview in both themes. Fixture numbers on screen match `fixtures.md`. No blank R anywhere without a visible reason.

## Out of scope
Real data, imports beyond the lab flow, database tables beyond `allowlist`, price data, the trade chart and `reconcileRunningPnl`.

## Open decisions (carried to the Phase 4 spec)
1. **M1 price-data source** for EUR/USD, USD/CAD and DXY. TradeZella's chart uses a Dukascopy feed, so Dukascopy is a candidate; licensing and fit with FTMO cTrader prices to be checked. It also feeds MAE/MFE and running P&L.
2. **Economic-calendar source** for news-rule flags on the Plan tab.

## Not yet captured (does not block Phase 1)
Dashboard Filters categories beyond General, Start My Day template picker, Reports ▾ list and the News, Premium/Discount, Session tag tabs, the First Import report body.
