# Handoff — where Chartemis stands (16 Nov 2026)

## Done (in claude.ai, before Claude Code)
- Name, brand and slogans; design tokens (both themes, WCAG AA checked).
- Master plan (now v3 in `docs/master-plan.md`).
- Gate D v1 mockups: 8 screens (images in `docs/design/mockups/`, live canvas https://claude.ai/artifact/V7mjaYM4obQaHkbyZuegxQ). Verdict: functionally right, **visually generic, Greek theme weak**. Replaced by the v2 direction.
- Feature-parity research: `docs/research/feature-parity.md` (75 TradeZella features + 11 from rivals, formulas, 8 accepted decisions).
- Design direction v3: `docs/design/design-direction.md` — TradeZella layout (verified against about 60 screenshots in `design/reference/tradezella/raw/`), Chartemis skin, mythos at signature moments, design in code.

## Decided on 14 Nov
- Phases renumbered 1–6. Phase 1 = foundation + design lab (Gate D happens in code).
- Full TradeZella parity; layout near-identical; plain labels.
- All 8 research decisions accepted (see the parity doc). Price-data source still to research.

## Done in Claude Code (15 Nov, branch `phase-1a-foundation`)
- Plan-mode review of the docs; Phase 1A refined and approved (`docs/phases/phase-1.md`).
- pnpm workspace; `packages/core` aligned with the trading docs; trade rule functions with tests (R, stop, breakeven, window/session, excursion, pip value); `rules-auditor` run and its code findings fixed.
- `apps/web`: Next.js 16, tokens/themes/fonts, Google sign-in + allowlist code, migration 0001, CI, Playwright smoke.

## Decided on 15 Nov
- `wrong trigger`, `dual sweep violation`, `no dxy confirmation` are active mistake tags (rubric wording still to be updated by Ikram).
- Fixture-month R values stay as given.
- `reconcileRunningPnl` moves to the Phase 4 spec.
- Breakeven is `|R| ≤ 0.1`, boundary included.
- `allowlist` is the one table without `user_id`.

## Decided on 16 Nov
- The FTMO account is in **USD**; the 12 Oct fixture and the docs now use $.
- Drawdown rule: risk returns to 1% once half of the **deepest drawdown reached** is recovered (risk_management §3 reworded; mirror it in the claude.ai Trading project).
- Allowlist emails are compared as mailboxes: lower case, `googlemail.com` = `gmail.com` (migrations 0002–0003 and `apps/web/src/lib/auth/email.ts`).

## Status on 16 Nov (reported by Ikram)
- Staging two-account test passed before migrations 0002–0003: the allowed account signs in, the second account is refused by the hook, and it has no `auth.users` row. Re-run it once after 0002–0003.
- Vercel previews sit behind Vercel Deployment Protection and need a Vercel login.
- Prod Supabase is untouched (no migrations, no users).

## Next actions, in order
1. **Ikram + Claude Code:** staging is wired and tested. Remaining for 1A: review and merge the PR, then set up **prod** Supabase (migrations, hook, URL configuration, allowlist row) on Ikram's separate go-ahead.
2. Merge 1A. Start **1B** (design system at `/lab/system`, `pnpm screens`). First task of 1B: sort `design/reference/tradezella/raw/` into named screens so `ui-reviewer` can compare.
3. **1C:** app shell + lab screens. Dashboard and Trade page first.
4. Research an M1 price-data source (EUR/USD, USD/CAD, DXY) and an economic-calendar source; record the decisions before writing the Phase 4 spec.

## Open questions (ask Ikram when they matter)

| # | Question | Needed by |
|---|---|---|
| 2 | 12 Oct trade: setup `frankfurt sweep reversal` (Traditional SMC) is logged against the Session Liquidity Model. Which model was it? | 1C (`/lab/trade/12-oct`) |
| 3 | Drawdown rule, follow-ups: when does "deepest drawdown" reset (at a new equity peak?), and does a fall back to −5% after restoring cut risk again? Also: does the reworded §3 make risk_management v4.1? | Phase 2 |
| 4 | Pip size 0.0001 for USD/CAD is market convention, not in the trading docs. Add a line to risk_management §1? | Phase 4 |
| 5 | Breakeven: compare the raw R or the R rounded to 2 decimals (+0.104R shows as +0.10R but counts as a win today)? | Phase 4 |
| 6 | Excursion check: the doc rule passes a losing long whose MFE is below entry. Extend to "MFE ≥ max(entry, exit), MAE ≤ min(entry, exit)"? | Phase 4 |
| 7 | Profit factor 2.86 in fixtures.md only holds if the +0.02R breakeven trade is left out of gross profit. Confirm BE trades are excluded from PF. | Phase 5 |
| 8 | Journaling streak 13 with 14 journaled trading days: does today count only once the day is finished? | 1C |
| 9 | Fixtures lack Dashboard data: Health score, drawdown, balance curve, day win %, exit times, prices and costs for 10 of 12 trades. | Start of 1C |
| 10 | Sidebar (design-direction §2.1) has no entry for Start My Day or Settings and keeps "Resources". | 1C |
| 11 | `/lab` must be reachable by the screenshot script without Google sign-in. Proposal: `/lab` public, fixture data only. | 1B |
| 12 | Health score edge cases: PF bands jump from 50 to 20 below 1.8; recovery band jumps 69 → 70; drawdown % can exceed 100; consistency is unbounded. | Phase 5 spec |
| 13 | View mode is labelled "$". Ikram's FTMO account is USD, but accounts carry a currency: label the mode by account currency? | Phase 2 |
| 14 | Seeds (Core Playbook, account types, Progress rules) need a per-user seeding rule to fit `user_id` on every table. | Phase 2–3 specs |
| 15 | Exact TradeZella layouts for screens without a screenshot (list in design-direction §9). | 1C |

## Model use
Claude Fable 5.2 is included in Pro until 07:59 UK, Monday 17 Nov (up to 50% of the weekly limit, one free reset under Settings → Usage). Use it for: the plan-mode review of these docs, the design system (1B), and the Dashboard and Trade page lab screens. Switch with `/model`. Use Opus/Sonnet for scaffolding and routine work.
