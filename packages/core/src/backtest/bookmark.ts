import { isValidTimeZone } from "../accounts/limits";
import { LINE_BREAK } from "../models/types";
import { parseWallTime, wallTime } from "../time/zones";

/**
 * A backtest session's replay bookmark (N06, #181; decisions R1–R5 A, Ikram 15 Dec 2026): where you
 * stopped the replay, so the next sitting starts there. One per session (R5). Skipped setups are
 * notes, never missed trades, so they never reach Stats or Compare (R2). Resuming fills the entry
 * row and never saves (`resumeRow`). The live save (0040, `save_session_bookmark`) refuses what
 * `bookmarkProblems` refuses, in these words.
 */

/** The timeframes offered (R4); anything else is typed, up to 8 characters. */
export const BOOKMARK_TIMEFRAMES = ["M1", "M5", "M15", "M30", "H1", "H4", "D1"] as const;

export const BOOKMARK_LIMITS = {
  timeframe: 8,
  chartUrl: 500,
  skipped: 10,
  skippedNote: 140,
  next: 280,
  plan: 280,
  /** The stored body, as JSON (the 0040 table check). */
  bodyBytes: 16_384,
} as const;

export interface BookmarkSkipped {
  /** Market wall time "YYYY-MM-DDTHH:MM", in the bookmark's zone. */
  readonly at: string;
  readonly note: string;
}

export interface BookmarkOpenTrade {
  readonly direction: "long" | "short";
  readonly entry: number;
  /** What you planned to do with it, one line. */
  readonly plan: string;
}

/** The stored bookmark. */
export interface BacktestBookmark {
  /** Market wall time "YYYY-MM-DDTHH:MM" where you stopped, in `zone`. */
  readonly at: string;
  /** The zone `at` was written in: the session's chart zone (or yours) when saved. */
  readonly zone: string;
  readonly symbol: string;
  readonly timeframe: string | null;
  /** https only, opened in a new tab with rel="noopener noreferrer". */
  readonly chartUrl: string | null;
  readonly skipped: readonly BookmarkSkipped[];
  readonly next: string | null;
  readonly openTrade: BookmarkOpenTrade | null;
}

/** Each problem in the words the form (and 0040) shows. */
export const BOOKMARK_PROBLEMS = {
  at: "Give the market date and time you stopped at.",
  atSkipped: "That time falls in the hour skipped by a clock change. Pick another minute.",
  zone: "The bookmark's time zone isn't one we know.",
  symbol: "Pick one of this session's instruments.",
  timeframe: `A timeframe is up to ${BOOKMARK_LIMITS.timeframe} letters or digits, such as M5 or H1.`,
  chartUrl: "A chart link must start with https:// and be a full web address.",
  skippedCount: `Up to ${BOOKMARK_LIMITS.skipped} skipped setups.`,
  skippedAt: "Give each skipped setup a time (HH:MM).",
  skippedNote: `Describe each skipped setup in one line of up to ${BOOKMARK_LIMITS.skippedNote} characters.`,
  next: `Next focus is one line of up to ${BOOKMARK_LIMITS.next} characters.`,
  openEntry: "Give the open trade's entry as a price above 0.",
  openPlan: `The open trade's plan is one line of up to ${BOOKMARK_LIMITS.plan} characters.`,
  size: "This bookmark is too long to save. Shorten the notes.",
} as const;

export type BookmarkProblemKey = keyof typeof BOOKMARK_PROBLEMS;

const WALL_MINUTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TIMEFRAME = /^[A-Za-z0-9]{1,8}$/;
const chars = (s: string) => [...s].length;
const line = (s: string, max: number) => chars(s) >= 1 && chars(s) <= max && !LINE_BREAK.test(s);

/** Whether a chart link is an absolute https:// address (never javascript:, data: or http:). */
export function isChartUrl(text: string): boolean {
  if (chars(text) > BOOKMARK_LIMITS.chartUrl || LINE_BREAK.test(text) || /\s/.test(text)) return false;
  // Core has no URL parser: https://, then a host of letters, digits, dots and hyphens (no user:password@), an optional port, then a path.
  return /^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*(?::\d{1,5})?(?:[/?#][^\s]*)?$/i.test(text);
}

/** UTF-8 length of a string (core has no TextEncoder). */
function utf8Bytes(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

/**
 * Problems with a bookmark, keyed by field, at most one per field, in field order. `symbols` are the
 * session's instruments the bookmark may name. Text fields are read as given: the caller trims.
 */
export function bookmarkProblems(b: BacktestBookmark, symbols: readonly string[]): Partial<Record<BookmarkProblemKey, string>> {
  const out: Partial<Record<BookmarkProblemKey, string>> = {};
  const zoneOk = isValidTimeZone(b.zone);
  if (!WALL_MINUTE.test(b.at)) out.at = BOOKMARK_PROBLEMS.at;
  else if (zoneOk) {
    const p = parseWallTime(b.at, b.zone);
    if (!p.ok) out.at = p.reason === "skipped" ? BOOKMARK_PROBLEMS.atSkipped : BOOKMARK_PROBLEMS.at;
  }
  if (!zoneOk) out.zone = BOOKMARK_PROBLEMS.zone;
  if (!symbols.includes(b.symbol)) out.symbol = BOOKMARK_PROBLEMS.symbol;
  if (b.timeframe !== null && !TIMEFRAME.test(b.timeframe)) out.timeframe = BOOKMARK_PROBLEMS.timeframe;
  if (b.chartUrl !== null && !isChartUrl(b.chartUrl)) out.chartUrl = BOOKMARK_PROBLEMS.chartUrl;
  if (b.skipped.length > BOOKMARK_LIMITS.skipped) out.skippedCount = BOOKMARK_PROBLEMS.skippedCount;
  if (b.skipped.some((s) => !WALL_MINUTE.test(s.at) || (zoneOk && !parseWallTime(s.at, b.zone).ok))) out.skippedAt = BOOKMARK_PROBLEMS.skippedAt;
  if (b.skipped.some((s) => !line(s.note, BOOKMARK_LIMITS.skippedNote))) out.skippedNote = BOOKMARK_PROBLEMS.skippedNote;
  if (b.next !== null && !line(b.next, BOOKMARK_LIMITS.next)) out.next = BOOKMARK_PROBLEMS.next;
  if (b.openTrade) {
    if (!Number.isFinite(b.openTrade.entry) || b.openTrade.entry <= 0) out.openEntry = BOOKMARK_PROBLEMS.openEntry;
    if (!line(b.openTrade.plan, BOOKMARK_LIMITS.plan)) out.openPlan = BOOKMARK_PROBLEMS.openPlan;
  }
  if (Object.keys(out).length === 0 && utf8Bytes(JSON.stringify(b)) > BOOKMARK_LIMITS.bodyBytes) out.size = BOOKMARK_PROBLEMS.size;
  return out;
}

/** The form's typed values (text, as typed). Empty optional fields mean "none". */
export interface BookmarkForm {
  readonly date: string;
  readonly time: string;
  readonly zone: string;
  readonly symbol: string;
  readonly timeframe: string;
  readonly chartUrl: string;
  readonly skipped: readonly { readonly time: string; readonly note: string }[];
  readonly next: string;
  readonly openTrade: { readonly direction: "long" | "short"; readonly entry: string; readonly plan: string } | null;
}

const HHMM = /^([01]?\d|2[0-3]):?([0-5]\d)$/;
/** "9:05", "0905" and "09:05" read as "09:05"; anything else as null. */
export function readHhmm(text: string): string | null {
  const m = HHMM.exec(text.trim());
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
}

/**
 * The form read into a bookmark (trimmed; empty optional fields to null; a skipped line with
 * neither time nor note dropped). Times are on the bookmark's date. Returns the bookmark and its
 * problems; save only when there are none.
 */
export function bookmarkFromForm(f: BookmarkForm, symbols: readonly string[]): { readonly bookmark: BacktestBookmark; readonly problems: Partial<Record<BookmarkProblemKey, string>> } {
  const date = f.date.trim();
  const time = readHhmm(f.time);
  const opt = (s: string) => (s.trim() ? s.trim() : null);
  const tf = opt(f.timeframe);
  const bookmark: BacktestBookmark = {
    at: time ? `${date}T${time}` : `${date}T${f.time.trim()}`,
    zone: f.zone,
    symbol: f.symbol,
    timeframe: tf ? tf.toUpperCase() : null,
    chartUrl: opt(f.chartUrl),
    skipped: f.skipped
      .filter((s) => s.time.trim() || s.note.trim())
      .map((s) => {
        const t = readHhmm(s.time);
        return { at: t ? `${date}T${t}` : "", note: s.note.trim() };
      }),
    next: opt(f.next),
    openTrade: f.openTrade
      ? {
          direction: f.openTrade.direction,
          entry: f.openTrade.entry.trim() ? Number(f.openTrade.entry.trim().replace(",", ".")) : Number.NaN,
          plan: f.openTrade.plan.trim(),
        }
      : null,
  };
  return { bookmark, problems: bookmarkProblems(bookmark, symbols) };
}

/** A bookmark back into the form (the Edit form opens on it). */
export function bookmarkToForm(b: BacktestBookmark): BookmarkForm {
  return {
    date: b.at.slice(0, 10),
    time: b.at.slice(11, 16),
    zone: b.zone,
    symbol: b.symbol,
    timeframe: b.timeframe ?? "",
    chartUrl: b.chartUrl ?? "",
    skipped: b.skipped.map((s) => ({ time: s.at.slice(11, 16), note: s.note })),
    next: b.next ?? "",
    openTrade: b.openTrade ? { direction: b.openTrade.direction, entry: String(b.openTrade.entry), plan: b.openTrade.plan } : null,
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** A wall time written in one zone, read in another ("YYYY-MM-DDTHH:MM"); null when unreadable. */
export function wallIn(at: string, from: string, to: string): string | null {
  if (from === to) return WALL_MINUTE.test(at) ? at : null;
  if (!isValidTimeZone(from) || !isValidTimeZone(to)) return null;
  const p = parseWallTime(at, from);
  if (!p.ok) return null;
  const w = wallTime(p.at, to);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}T${pad(w.hour)}:${pad(w.minute)}`;
}

/** What Resume puts in the entry row. `symbol` null: the bookmark's instrument isn't offered any more. */
export interface ResumeRow {
  readonly date: string;
  readonly open: string;
  readonly symbol: string | null;
  /** The bookmark's own symbol when it can't be used (named, so Resume can ask for another). */
  readonly missingSymbol: string | null;
}

/**
 * The entry row a bookmark resumes into, in the zone the row reads times in (the session's chart
 * zone, or yours). A bookmark written in another zone is moved to the same instant, so 23:30 in New
 * York resumes on the next day in London. Null when the bookmark's time can't be read. Never saves.
 */
export function resumeRow(b: BacktestBookmark, rowZone: string, symbols: readonly string[]): ResumeRow | null {
  const at = wallIn(b.at, b.zone, rowZone);
  if (!at) return null;
  const ok = symbols.includes(b.symbol);
  return { date: at.slice(0, 10), open: at.slice(11, 16), symbol: ok ? b.symbol : null, missingSymbol: ok ? null : b.symbol };
}

/**
 * The bookmark moved to a saved trade's close (R3: offered after each saved trade, one click, never
 * automatic). Everything else is kept; the close is a wall time in `rowZone`.
 */
export function moveBookmark(b: BacktestBookmark, closeAt: string, rowZone: string, symbol: string): BacktestBookmark {
  return { ...b, at: closeAt, zone: rowZone, symbol };
}

/** A new bookmark at a trade's close, with nothing else filled (when there was none to move). */
export function bookmarkAt(at: string, zone: string, symbol: string): BacktestBookmark {
  return { at, zone, symbol, timeframe: null, chartUrl: null, skipped: [], next: null, openTrade: null };
}
