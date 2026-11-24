# Phase 2 — Accounts

Approved by Ikram on 23 Nov 2026. Goal: accounts are real, saved in Supabase and private to the user, with firm limits calculated in tested core code and one account selector across the app.

**Exit (master-plan §5):** one account of each seeded type plus a custom type; switching accounts changes every number; limit maths unit-tested. Trades arrive in Phase 4, so in Phase 2 "every number" means the account's own figures: balance, limits, target, fees and payouts.

## Decisions (Ikram, 23 Nov 2026)

| # | Decision |
|---|---|
| Q71 | Daily loss is configurable per account: basis, % or fixed amount, base balance, reset time and zone. |
| Basis | `start_of_day_balance` (form default), `start_of_day_equity` (kept from Q68), `higher_of_balance_or_equity`, `trailing_equity`. |
| Trailing | Daily floor = highest equity today − limit, restarting at each daily reset. |
| Base balance | Every % firm limit (daily loss, max loss, targets) uses `base_balance`, which a scaling plan can raise. Initial balance stays. |
| Defaults | Turning on Daily loss prefills 5%, day-start balance, 00:00 Europe/Prague. All editable. No firm names or presets. |
| News flag | `enforce_news_lockout` controls a **firm** warning only. Ikram's own risk_management §4 rules stay on for every account. Stored now; the warning and its window are defined in the news phase. |
| Q3 | The deepest drawdown resets at a new equity peak. Falling back to −5% after restoring cuts risk to 0.5% again. Exactly −5.00% cuts; exactly half recovered restores. |
| Q82 | Past −10%, risk stays at 0.5% until equity is also better than −5%. −5% or worse always means 0.5%. |
| Q83 | Base balance may be below initial balance. The form warns and asks for a second look. |
| Q84 | Names are unique among **active** accounts. Restoring an archived account whose name is in use asks for a new name. |
| Q85 | Equity exactly on a firm's floor shows as hit. |
| Q13 | The money view mode shows the account's currency. A mixed-currency selection never adds money together and says so. |
| Q14 | Default account types are added per user by an idempotent step on first use, not by a trigger on `auth.users`. Phase 3 seeds follow the same pattern. |
| Tables | The table stays `accounts`. Personal risk rules are not stored per account: they stay read-only in core `RULES`. Accounts are archived, never deleted. |
| Q89 | An archived account can only be renamed or restored. |
| Q90 | An account's currency is set once, when it is added. |
| Q91 | Real accounts have an optional Rules source field. |
| Q92 | The Dashboard slogan stays hidden until the real Dashboard has data (Q20). |
| Form | On a new account, Base balance follows Initial until edited; a saved account's base never moves by itself. Reset zones are a fixed list of 12 exact names. |
| Q93 | Mixed currencies: the money button is disabled with the reason. R and pips still work. |
| Q94, Q96 | Before any trade, the challenge widget uses the **base balance** as today's balance: target, floors, and 0 of N trading days. Equity-based floors show "Needs live equity". |
| Q95 | Fees, resets and payouts show a total for each and "Net from the firm" = payouts − fees − resets. They don't change balances or limits. |
| Q97 | The card says when the firm's trading day began, with its reset time and zone. |
| Q81 (open) | Fees, resets and payouts are recorded but do not change balances or limits yet. |

## 2A — Data and limit maths (branch `phase-2a-accounts-data`)
- **Migrations `0004_accounts.sql`, `0005_accounts_hardening.sql`, `0006_reset_zone_names.sql`, `0007_money_not_nan.sql`, plus `0008_save_account.sql` and `0009_account_guards.sql` from 2B:** `account_types`, `accounts`, `account_rules`, `prop_transactions`; RLS and column-level grants; composite foreign keys so a row can't point at another user's account; data checks; `seed_account_types()`.
- **Core `packages/core/src/accounts/`:** `limitAmount`, `dailyLossFloor`, `maxLossFloor`, `profitTargetBalance`, `floorStatus`, `isValidTimeZone`, `tradingDay`, `drawdownRiskState`. An equity-based floor returns `needs-equity` when equity is unknown, never a guess. A floor is never negative, and a fixed loss limit above the base returns `limit-above-base` instead of throwing.
- **Checks:** Vitest boundaries, `rules-auditor`, `supabase/tests/accounts_rls.sql` on staging.

## 2B — Real app shell and Accounts settings (branch `phase-2b-accounts-settings`)
- The signed-in app moves onto `components/shell/`. `/` becomes the empty Dashboard. Screens not built yet show as disabled "Soon".
- Real `/settings/accounts`, `/add`, `/[account]` and `/settings/trading`, reusing `components/settings/accounts.tsx` with data passed in, so `/lab` keeps working on fixtures.
- Server actions check the user first, then rebuild and validate the input. Accounts save through `save_account` and breakeven thresholds through `save_breakevens`, each one transaction running as the caller. A fixed **loss** limit above the base balance is a form error; a profit target may exceed it. Reset zones are picked from a fixed list of exact names (Intl ignores case, the database does not), and a refused zone shows as a field error.
- Custom account types, with rename. Archive and restore with a confirm step. An archived account opens as rename-or-restore (Q89).
- Form additions: basis, base balance (replaces "Percent of"), reset zone, Rules source, firm news flag. The flag is stored now; its warning arrives with the news screens.
- Lab pages receive no server actions, so `/lab` can never write to the database.

## 2C — Selector, money, prop transactions, challenge widget (branch `phase-2c-accounts-selector`)
- Account selector in the page header: single, several or all. Stored in a cookie and checked on the server against the user's own accounts. Archived accounts are hidden unless selected.
- View-mode labels and money formatting follow the selection (Q13).
- Fees, resets and payouts on the account page: add, edit, totals, masked in privacy.
- Challenge widget: target, daily and max-loss floors, trading days against the minimum. These two screens have no lab version, so they go into `/lab` first for Ikram's approval.

## Verification
1. `pnpm typecheck`, `lint`, `test`, `build`, `e2e` on each PR, with axe in both themes.
2. `pnpm screens`, then `ui-reviewer`; `rules-auditor` after rule or stats changes.
3. On the staging preview: one account of each seeded type plus a custom type; switching changes the figures; the choice survives a reload; a second user sees nothing.
4. Hand check: $102,000 at midnight on 100k gives a $97,000 floor; base 125k gives a $6,250 daily limit.

Migrations 0004–0011 are on staging. Prod gets them only on Ikram's separate go-ahead, and **they must reach prod before 2B reaches `main`**, because the real home page reads the accounts tables.
