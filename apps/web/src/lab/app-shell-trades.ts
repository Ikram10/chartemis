/**
 * The signed-in Dashboard on real trades, in the lab (4B-iii-a): the fixture month through the same
 * ledger (core `accountLedger`) and KPI maths (`kpiFigures`) the real page uses. Nothing is saved.
 */
import { accountLedger, parseWallTime, TZ_UK } from "@chartemis/core";
import { challengeView } from "@/lib/accounts/challenge";
import { kpiFigures } from "@/lib/trades/kpis";
import type { TodayAccount } from "@/lib/today/today";
import { LAB_INSTANT } from "./challenge-data";
import { FIXTURE_TRADES } from "./fixtures";
import { FTMO_ACCOUNT } from "./settings-data";
import { LAB_SETTINGS } from "./trading-settings";

const ukAt = (wall: string) => {
  const p = parseWallTime(wall, TZ_UK);
  if (!p.ok) throw new Error(`Fixture time "${wall}" is not a UK time`);
  return p.at;
};

/** A fixture trade closes on the day it opened; `closedAt` is its UK clock time. */
const closedAt = (t: (typeof FIXTURE_TRADES)[number]) => ukAt(`${t.openedAt.slice(0, 10)}T${t.closedAt}`);

/** The month's trades closed by the lab clock (19 Nov 10:48 UK), as the real page reads them. */
const closed = FIXTURE_TRADES.filter((t) => closedAt(t).getTime() <= LAB_INSTANT.getTime());

export const LAB_LEDGER = accountLedger({
  start: FTMO_ACCOUNT.baseBalance,
  trades: closed.map((t) => ({ tradeType: "live" as const, openedAt: ukAt(t.openedAt), closedAt: closedAt(t), net: t.net })),
  transactions: [],
  now: LAB_INSTANT,
  timeZone: TZ_UK,
  dayReset: FTMO_ACCOUNT.rules.dailyLoss ? { time: FTMO_ACCOUNT.rules.dailyLoss.resetTime, zone: FTMO_ACCOUNT.rules.dailyLoss.resetZone } : null,
});

export const LAB_KPIS = kpiFigures([
  {
    currency: FTMO_ACCOUNT.currency,
    breakevenR: FTMO_ACCOUNT.breakevenR,
    startBalance: FTMO_ACCOUNT.baseBalance,
    trades: closed.map((t) => ({ r: t.r, net: t.net, pips: t.pips, day: t.openedAt.slice(0, 10) })),
  },
]);

export const LAB_TRADED_ACCOUNT: TodayAccount = {
  id: FTMO_ACCOUNT.id,
  name: FTMO_ACCOUNT.name,
  currency: FTMO_ACCOUNT.currency,
  active: true,
  view: challengeView({
    account: FTMO_ACCOUNT,
    balance: LAB_LEDGER.balance,
    equity: LAB_LEDGER.balance,
    dayStartBalance: LAB_LEDGER.dayStartBalance,
    ownDay: LAB_LEDGER.ownDay,
    highestBalance: LAB_LEDGER.peak,
    tradingDays: LAB_LEDGER.tradingDays,
    now: LAB_INSTANT,
    maxRiskPct: LAB_SETTINGS.risk.maxRiskPct,
  }),
};
