/**
 * Rebuilds the trading settings and instrument list a browser sends, field by field, before they
 * reach the database (0016 checks again). Only known fields are copied; a wrong type anywhere makes
 * the whole input unreadable (null), never a partial save. Whether the values make sense is core's
 * `settingsIssues` / `instrumentIssues`, run by the action after this.
 */
import type { ExecutionWindowSetting, Instrument, NewsMode, NewsReleaseSetting, SessionSetting, TradingSettings } from "@chartemis/core";
import type { InstrumentRow } from "@/components/trading-settings/store";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODES: readonly NewsMode[] = ["session", "window", "warn"];
const ASSET_CLASSES: readonly Instrument["assetClass"][] = ["forex", "index", "commodity", "crypto", "other"];

class Unreadable extends Error {}
const fail = (): never => {
  throw new Unreadable();
};

const obj = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : fail());
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) && v.length <= max ? v : fail());
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : fail());
const numOrNull = (v: unknown): number | null => (v === null ? null : num(v));
const bool = (v: unknown): boolean => (typeof v === "boolean" ? v : fail());
/** Text the checks will judge (blank, too long, line breaks); only its size is capped here. */
const text = (v: unknown, max = 200): string => (typeof v === "string" && v.length <= max ? v : fail());
const id = (v: unknown): string => (typeof v === "string" && v.length >= 1 && v.length <= 80 && !/[\r\n]/.test(v) ? v : fail());
const zone = (v: unknown): string => text(v, 64);

function session(v: unknown): SessionSetting {
  const o = obj(v);
  return { id: id(o.id), label: text(o.label), start: num(o.start), end: num(o.end), entriesAllowed: bool(o.entriesAllowed) };
}

function windowOf(v: unknown): ExecutionWindowSetting {
  const o = obj(v);
  return { id: id(o.id), label: text(o.label), sessionId: id(o.sessionId), start: num(o.start), end: num(o.end) };
}

function release(v: unknown): NewsReleaseSetting {
  const o = obj(v);
  const mode = MODES.includes(o.mode as NewsMode) ? (o.mode as NewsMode) : fail();
  return { key: id(o.key), mode, minutes: numOrNull(o.minutes) };
}

export function parseSettings(v: unknown): TradingSettings | null {
  try {
    const o = obj(v);
    const r = obj(o.risk);
    const d = r.drawdown === null ? null : obj(r.drawdown);
    const n = obj(o.news);
    const late = n.lateRelease === null ? null : obj(n.lateRelease);
    const orderType = r.orderType === "limit" || r.orderType === "any" ? r.orderType : fail();
    return {
      timeZone: zone(o.timeZone),
      anchorZone: o.anchorZone === null ? null : zone(o.anchorZone),
      risk: {
        maxRiskPct: numOrNull(r.maxRiskPct),
        discretionRiskPct: numOrNull(r.discretionRiskPct),
        dailyStopPct: numOrNull(r.dailyStopPct),
        maxTradesPerDay: numOrNull(r.maxTradesPerDay),
        maxOpenRiskPct: numOrNull(r.maxOpenRiskPct),
        drawdown: d && { triggerPct: num(d.triggerPct), reducedRiskPct: num(d.reducedRiskPct), restoreFraction: num(d.restoreFraction) },
        orderType,
        stopNeverWidened: bool(r.stopNeverWidened),
      },
      sessions: list(o.sessions, 50).map(session),
      executionWindows: list(o.executionWindows, 50).map(windowOf),
      news: {
        releases: list(n.releases, 50).map(release),
        cancelPendingMinutesBefore: numOrNull(n.cancelPendingMinutesBefore),
        lateRelease: late && { fromSessionId: id(late.fromSessionId), blocksSessionId: id(late.blocksSessionId) },
      },
    };
  } catch (e) {
    if (e instanceof Unreadable) return null;
    throw e;
  }
}

function instrument(v: unknown): InstrumentRow {
  const o = obj(v);
  const p = obj(o.pipValue);
  const kind = p.kind === "fixed" || p.kind === "quoteDivided" ? p.kind : fail();
  const assetClass = ASSET_CLASSES.includes(o.assetClass as Instrument["assetClass"]) ? (o.assetClass as Instrument["assetClass"]) : fail();
  return {
    id: typeof o.id === "string" && UUID.test(o.id) ? o.id.toLowerCase() : fail(),
    symbol: text(o.symbol),
    label: text(o.label),
    assetClass,
    pipSize: num(o.pipSize),
    pipValue: { kind, amount: num(p.amount) },
    archived: bool(o.archived),
  };
}

export function parseInstrumentRows(v: unknown): InstrumentRow[] | null {
  try {
    const rows = list(v, 1000).map(instrument);
    return new Set(rows.map((r) => r.id)).size === rows.length ? rows : null;
  } catch (e) {
    if (e instanceof Unreadable) return null;
    throw e;
  }
}

/** A rev the page loaded: 0 before the first save. */
export const parseRev = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 2 ** 31 ? v : null);
