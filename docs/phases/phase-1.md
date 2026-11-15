# Phase 1 — Foundation + Design Lab (draft v2 for plan-mode review)

Goal: a running, deployed app shell with Google sign-in, and a `/lab` that shows every V1 screen in the new design with fixture data. Gate D (design approval) happens here.

Status: **draft v2** (15 Nov 2026, updated from the TradeZella screenshot review). The first Claude Code session refines this in plan mode, then Ikram approves. Layout authority: `docs/design/design-direction.md` v3 and the screenshots in `design/reference/tradezella/`.

## 1A — Scaffold and auth (branch `phase-1a-foundation`)
1. pnpm monorepo: `apps/web` (Next.js App Router, TypeScript strict), `packages/core`, `packages/ui` (optional; or `apps/web/components`), `supabase/`.
2. Carry over `packages/core` from the old Firebase repo (`C:\Dev\Chartemis`, repo `Ikram10/chartemis`) where it matches the docs; delete anything Firebase-specific. Vitest set up; existing tests green.
3. Tailwind v4 + shadcn/ui + Lucide; next-themes with `midnight` (default) and `marble`; tokens from `docs/design/tokens.json` as CSS variables; `next/font` for Cinzel, Inter, JetBrains Mono.
4. Supabase: staging project linked; migration 0001 = `allowlist` table + RLS; Google OAuth; middleware that signs out anyone not on the allowlist.
5. CI (GitHub Actions): typecheck, lint, Vitest, Playwright smoke, build. Vercel project with preview deploys.
6. **Core rules the lab depends on** (pure functions in `packages/core`, each with unit tests; no UI yet):
   - `computeR`: R after commission and swap; never returns blank, returns `no-stop` instead.
   - `validateStop`: rejects a stop equal to entry or on the wrong side.
   - `isBreakeven`: within ±0.1R.
   - `deriveWindow` and `deriveSession`: hourly labels from `audit_rubric.md` §4 (`7 - 8am` … `3 - 4pm`), shifted one hour earlier in DST-mismatch weeks; `london` / `new york`.
   - `checkExcursion`: for a long, MFE ≥ exit and MAE ≤ entry (reverse for shorts); returns a data-quality flag on failure.
   - `reconcileRunningPnl`: first point ≈ minus costs, last point = net.
   - Test fixture: the 12 Oct EUR/USD trade (entry 1.12016, stop 1.11979, 16 lots, £160 per pip, £80 commission, gross £1,120, net £1,040) must give about 1.76R net.

**Exit:** sign in with Ikram's Google account on the Vercel URL; another Google account is refused; CI green; core tests green.

## 1B — Design system in code (branch `phase-1b-design-system`)
1. `/lab/system`: colour swatches with contrast ratios, type scale, spacing, buttons, inputs, selects, segmented control (including the $ · % · R · pips · privacy view-mode switch), chips/tags with description tooltips, stat widget, semicircle gauge, ring, two-bar, radar (6-axis Health and 5-axis Discipline), area chart, bar chart, scatter plot, heat map, calendar (month with weekly totals), data table, tabs, tooltip, filter panel with category list, rich-text editor toolbar, star rating (pass/fail), result badge, rule-break badge, **No stop** and **data-quality** flags, sample-size greying, moon phase, laurel, empty state, loader, skeletons.
2. Shared chart theme (Recharts or visx) per design-direction §5.4.
3. Signature assets as SVG components: logo mark, laurel, meander, moon phases, column, owl, bow.
4. `pnpm screens`: Playwright script that visits every `/lab/*` route in both themes at 1440×900 full page and saves PNGs to `design/screens/`.

**Exit:** ui-reviewer passes `/lab/system` with no blockers; Ikram approves the system page.

## 1C — App shell + lab screens (branch `phase-1c-lab`)
App shell like TradeZella's (design-direction §2.1): top bar, sidebar with Add trade, collapsible icon rail with tooltips, page header with Filters, Date range, Account selector and the view-mode switch. Lab pages use `docs/design/fixtures.md`.

| Route | Screen |
|---|---|
| `/lab/sign-in` | Sign-in (signature moment) |
| `/lab/dashboard` | Dashboard, plus the Filters panel open (`?filters=open`) |
| `/lab/trades/day` · `/week` · `/table` | Trades in its three view modes |
| `/lab/trade/19-nov` | Trade page, unreviewed: Stats tab, Chart placeholder, Notes tab |
| `/lab/trade/16-nov` | Trade page, completed review with automatic fail; Strategy tab, Executions tab |
| `/lab/trade/12-oct` | Trade page showing the data-integrity flags (No stop, excursion error) from design-direction §3 |
| `/lab/trade/19-nov?pane=running-pnl` | Running P&L pane |
| `/lab/add-trade` · `/lab/import` | Add trade (executions table) and CSV import flow with preview |
| `/lab/start-my-day/plan` · `/review` | Start My Day, two tabs, with news-rule flags on the Plan tab |
| `/lab/notebook` | Notebook, including a trade note and the review template |
| `/lab/reports/performance` · `/overview` · `/tags` · `/compare` · `/calendar` · `/recaps` | Reports; Tags shows every category tab, the cross-analysis grid and sample-size greying |
| `/lab/strategies` · `/lab/strategies/core-playbook` | Strategies list and detail (rules, models, rubric, automatic fails, taxonomy, versions) |
| `/lab/progress` | Progress Tracker |
| `/lab/settings/accounts` · `/trading` · `/rules-fees` · `/tags` · `/import-history` | Settings pages (Trading shows ±0.1R breakeven; Rules & Fees shows per-lot commission; Tags shows description and Used count) |
| `/lab/collapsed` | Shell in collapsed rail state |
| `/lab/empty` | Empty states and loading |

Process per screen: build → `pnpm screens` → ui-reviewer → fix blockers and majors → next screen. Order: Dashboard, Trade page (all variants), Trades (Day, Week, Table), Start My Day, Reports, then the rest.

**Exit (Gate D):** Ikram approves every lab screen on the Vercel preview in both themes. Fixture numbers on screen match `fixtures.md`. No blank R anywhere without a visible reason.

## Out of scope
Real data, imports beyond the lab flow, database tables beyond `allowlist`, price data and the trade chart.

## Open decisions (carried to the Phase 4 spec)
1. **M1 price-data source** for EUR/USD, USD/CAD and DXY. TradeZella's chart uses a Dukascopy feed, so Dukascopy is a candidate; licensing and fit with FTMO cTrader prices to be checked. It also feeds MAE/MFE and running P&L.
2. **Economic-calendar source** for news-rule flags on the Plan tab.

## Not yet captured (does not block Phase 1)
Dashboard Filters categories beyond General, Start My Day template picker, Reports ▾ list and the News, Premium/Discount, Session tag tabs, the First Import report body.
