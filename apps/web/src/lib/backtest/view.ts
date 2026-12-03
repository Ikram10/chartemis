import { sessionRiskWarning } from "@chartemis/core";
import type { BacktestHomeProps } from "@/components/backtest/backtest-lab";
import type { BacktestData, LiveSession } from "./data";
import type { SessionFormValues } from "./input";
import { bucketOf, figuresOf, isRuleFollowing, sessionRowOf, type BacktestTrade, type BtSessionRow } from "./figures";

/**
 * The Backtesting pages' views from the reads (Phase 6B). Pure, so the lab twin and the tests build
 * the same views as the app. Until cohorts arrive (6C) the hero is every session's rule-following
 * graded trades; discretionary trades (Q186) and trades with no session (Q181) are counted apart.
 */

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const DAY_MONTH = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_ONLY = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });
const at = (d: string) => new Date(`${d}T00:00:00Z`);

/** "2 Dec 2026". */
export const dayLabel = (d: string) => DAY.format(at(d));

/** "5–30 Jan 2026", "28 Jan–3 Feb 2026", "20 Dec 2025–9 Jan 2026", or one day. */
export function rangeLabel(from: string, to: string): string {
  if (from === to) return dayLabel(from);
  const [fy, fm] = from.split("-");
  const [ty, tm] = to.split("-");
  if (fy !== ty) return `${dayLabel(from)}–${dayLabel(to)}`;
  if (fm !== tm) return `${DAY_MONTH.format(at(from))}–${dayLabel(to)}`;
  return `${DAY_ONLY.format(at(from))}–${dayLabel(to)}`;
}

export const sessionHref = (id: string) => `/backtest/${id}`;

export function sessionRow(s: LiveSession, trades: readonly BacktestTrade[], base = "/backtest"): BtSessionRow {
  return sessionRowOf(
    {
      id: s.id,
      name: s.name,
      model: s.modelName,
      account: s.accountName,
      studiedOn: dayLabel(s.studiedOn),
      range: rangeLabel(s.rangeFrom, s.rangeTo),
      goal: s.targetTrades,
      href: `${base}/${s.id}`,
      archived: s.archived,
    },
    trades.filter((t) => t.session === s.id),
  );
}

export function homeView(data: BacktestData, base = "/backtest"): BacktestHomeProps & { readonly hasAccount: boolean } {
  const inSessions = data.trades.filter((t) => t.session !== null);
  const followed = inSessions.filter(isRuleFollowing);
  const firstToGrade = inSessions.find((t) => !t.snapshot);
  return {
    hasAccount: data.accounts.length > 0,
    sessions: data.sessions.map((s) => sessionRow(s, data.trades, base)),
    hero: followed.length
      ? {
          title: "All sessions · rule-following graded trades",
          figures: figuresOf(followed),
          note: "Net R after costs, backtest only, across your models. By model and rule set comes next.",
          compareHref: null,
        }
      : null,
    discretionary: bucketOf(inSessions.filter((t) => t.snapshot?.discretionary)),
    notGraded: inSessions.filter((t) => !t.snapshot).length,
    notGradedHref: firstToGrade ? `${base}/${firstToGrade.session}` : null,
    noSession: bucketOf(data.trades.filter((t) => t.session === null)),
    newSessionHref: data.accounts.some((a) => a.active) ? `${base}/new` : null,
  };
}

export interface SessionPageView {
  readonly session: LiveSession;
  readonly row: BtSessionRow;
  readonly trades: readonly BacktestTrade[];
  /** "SLQ on Backtest · 5–30 Jan 2026 · 1% risk, $5 per lot." */
  readonly description: string;
  readonly riskWarning: string | null;
}

export function sessionView(data: BacktestData, id: string, base = "/backtest"): SessionPageView | null {
  const session = data.sessions.find((s) => s.id === id);
  if (!session) return null;
  const row = sessionRow(session, data.trades, base);
  const risk = session.riskPct === null ? "1.00 lot a trade (no risk %)" : `${session.riskPct}% risk a trade`;
  return {
    session,
    row,
    trades: data.trades.filter((t) => t.session === id),
    description: `${session.modelName} on ${session.accountName} · market ${row.range} · ${risk}, ${session.commissionPerLot} per lot in costs.`,
    riskWarning: sessionRiskWarning(session.riskPct, data.yourRiskPct),
  };
}

/** The form's values for an existing session. */
export function formValuesOf(s: LiveSession): SessionFormValues {
  return {
    name: s.name,
    accountId: s.accountId,
    modelId: s.modelId,
    studiedOn: s.studiedOn,
    rangeFrom: s.rangeFrom,
    rangeTo: s.rangeTo,
    symbol: s.symbol ?? "",
    riskPct: s.riskPct === null ? "" : String(s.riskPct),
    commissionPerLot: String(s.commissionPerLot),
    targetTrades: s.targetTrades === null ? "" : String(s.targetTrades),
  };
}

/**
 * A new session's values: the last session's model, account, sizing, symbol and goal (a run of
 * sessions usually shares them), today as the study day, and no name or range. With none before, the
 * only active backtest account and your Risk per trade.
 */
export function newFormValues(data: BacktestData, today: string): SessionFormValues {
  const active = data.accounts.filter((a) => a.active);
  const liveModels = data.models.filter((m) => !m.archived);
  const last = data.sessions.find((s) => active.some((a) => a.id === s.accountId) && liveModels.some((m) => m.id === s.modelId));
  if (last) return { ...formValuesOf(last), name: "", studiedOn: today, rangeFrom: "", rangeTo: "" };
  return {
    name: "",
    accountId: active.length === 1 ? active[0]!.id : "",
    modelId: liveModels.length === 1 ? liveModels[0]!.id : "",
    studiedOn: today,
    rangeFrom: "",
    rangeTo: "",
    symbol: "",
    riskPct: data.yourRiskPct === null ? "" : String(data.yourRiskPct),
    commissionPerLot: "",
    targetTrades: "",
  };
}
