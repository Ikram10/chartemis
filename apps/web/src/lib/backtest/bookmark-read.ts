import type { BacktestBookmark, BookmarkSkipped } from "@chartemis/core";

/**
 * A replay bookmark (N06, 0040) read from outside: the browser's save, or the stored body. Only the
 * stored shape is read, each field of its type and within a generous cap (core `bookmarkProblems`
 * checks the limits in the form's words); anything else is null, so it is never shown or sent on.
 */
const KEYS = ["at", "zone", "symbol", "timeframe", "chartUrl", "skipped", "next", "openTrade"] as const;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, cap: number): v is string => typeof v === "string" && v.length <= cap;
const orNull = (v: unknown, cap: number): v is string | null => v === null || text(v, cap);
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).every((k) => keys.includes(k)) && keys.every((k) => k in o);

export function readBookmark(raw: unknown): BacktestBookmark | null {
  if (!isObject(raw) || !onlyKeys(raw, KEYS)) return null;
  const { at, zone, symbol, timeframe, chartUrl, skipped, next, openTrade } = raw;
  if (!text(at, 32) || !text(zone, 64) || !text(symbol, 40) || !orNull(timeframe, 32) || !orNull(chartUrl, 1000) || !orNull(next, 1200)) return null;
  if (!Array.isArray(skipped) || skipped.length > 20) return null;
  const items: BookmarkSkipped[] = [];
  for (const s of skipped) {
    if (!isObject(s) || !onlyKeys(s, ["at", "note"]) || !text(s.at, 32) || !text(s.note, 600)) return null;
    items.push({ at: s.at, note: s.note });
  }
  let open: BacktestBookmark["openTrade"] = null;
  if (openTrade !== null) {
    if (!isObject(openTrade) || !onlyKeys(openTrade, ["direction", "entry", "plan"])) return null;
    const { direction, entry, plan } = openTrade;
    if ((direction !== "long" && direction !== "short") || typeof entry !== "number" || !Number.isFinite(entry) || !text(plan, 1200)) return null;
    open = { direction, entry, plan };
  }
  return { at, zone, symbol, timeframe, chartUrl, skipped: items, next, openTrade: open };
}
