/**
 * Challenge widget lab data (Phase 2C). The FTMO card is the fixture month on 19 Nov at 10:48.
 * The state samples are labelled "Sample" on screen.
 */

import { TZ_UK, zonedWallTimeToUtc } from "@chartemis/core";
import { challengeView } from "@/lib/accounts/challenge";
import { newDailyLoss, type AccountForm } from "@/lib/accounts/model";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { FTMO_ACCOUNT } from "./settings-data";
import { LAB_SETTINGS } from "./trading-settings";

/** The lab's Risk per trade (London/NY FX settings), so buffers show in R (D3). */
const RISK = LAB_SETTINGS.risk.maxRiskPct;

export const LAB_INSTANT = zonedWallTimeToUtc(2026, 11, 19, 10, 48, TZ_UK);

const balances = FIXTURE_TRADES.map((t) => t.balanceAfter);

/** After the fixture month: the last trade closed on 19 Nov, so the day started at the balance before it. */
export const FTMO_CHALLENGE = challengeView({
  account: FTMO_ACCOUNT,
  balance: FIXTURE_SUMMARY.endBalance,
  equity: FIXTURE_SUMMARY.endBalance,
  dayStartBalance: balances.at(-2)!,
  highestBalance: Math.max(FTMO_ACCOUNT.initialBalance, ...balances),
  tradingDays: new Set(FIXTURE_TRADES.map((t) => t.day)).size,
  now: LAB_INSTANT,
  maxRiskPct: RISK,
});

const sample = (patch: Partial<AccountForm>): AccountForm => ({ ...FTMO_ACCOUNT, ...patch, rules: { ...patch.rules } });
const at = (account: AccountForm, balance: number, dayStartBalance = balance, tradingDays = 0, maxRiskPct: number | null = RISK) =>
  challengeView({ account, balance, equity: balance, dayStartBalance, highestBalance: Math.max(balance, dayStartBalance), tradingDays, now: LAB_INSTANT, maxRiskPct });

const FTMO_RULES = FTMO_ACCOUNT.rules;

export const CHALLENGE_STATES = [
  { id: "day-one", name: "Day one", subtitle: "FTMO-style limits · no trades yet", view: at(sample({ rules: FTMO_RULES }), 100_000) },
  { id: "risk-off", name: "Risk per trade off", subtitle: "Buffers in money only", view: at(sample({ rules: FTMO_RULES }), 100_000, 100_000, 0, null) },
  { id: "max-binds", name: "Max loss binds today", subtitle: "Near the max floor after a bad run", view: at(sample({ rules: FTMO_RULES }), 91_000, 92_000, 5) },
  { id: "hit", name: "Daily loss hit", subtitle: "The day's loss went past the floor", view: at(sample({ rules: FTMO_RULES }), 94_800, 100_000, 3) },
  {
    id: "equity",
    name: "Needs live equity",
    subtitle: "Higher of balance or equity · trailing on equity",
    view: at(sample({ rules: { dailyLoss: { ...newDailyLoss(), basis: "higher_of_balance_or_equity" }, maxLoss: { mode: "pct", value: 10, kind: "trailing", trailingBase: "highest_equity" } } }), 100_000),
  },
  {
    id: "above-base",
    name: "Limit above the base",
    subtitle: "Base lowered below a fixed max loss",
    view: at(sample({ initialBalance: 10_000, baseBalance: 4_000, rules: { maxLoss: { mode: "amount", value: 5_000, kind: "static" }, minTradingDays: 4 } }), 4_000),
  },
] as const;
