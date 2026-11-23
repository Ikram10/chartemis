/**
 * Notebook lab data (design-direction §2.7), shaped like the master-plan §4 tables: `note_folders`,
 * `notes`, `templates` and `daily_entries`, each row with `userId` (RLS: user_id = auth.uid()).
 * Everything is derived from the fixture month and the Trade page data; no journal text is
 * invented. Day journals and Sessions Recap notes carry only unfilled templates and fields that
 * read "Not recorded", and are labelled as samples (Ikram, 19 Nov 2026).
 *
 * Privacy is applied here, not in the components (Ikram, 19 Nov 2026, Q49): in privacy mode $,
 * % of balance (Net ROI too), lots, commission and gross never leave this module as numbers.
 */

import { resultOf, type TradeResult } from "@/components/result-badge";
import { formatR, roundTo } from "@/lib/format";
import { formatUsd, MASK, sumAmounts, unitFor, type Amount, type ViewMode } from "@/lib/view-mode";
import { FIXTURE_TRADES, STARTING_BALANCE, type FixtureTrade } from "./fixtures";
import { dayResult } from "./reports-data";
import { MEMO_TEMPLATE_BODY, NOTE_TEMPLATES } from "./start-my-day-data";
import { FIXTURE_TODAY, JOURNALED_NO_TRADE_DAYS } from "./system-data";
import { amountsOf, netRoiPct, slugOf, TRADE_PAGES, type TradePageData } from "./trade-page-data";

export const LAB_USER_ID = "lab-user";
const LAB_ACCOUNT_ID = "ftmo-100k";

// ---------- Rows, one interface per table ----------

/** `note_folders.kind` (master-plan §4): day / recap / trade / backtest / free / custom. Every kind but custom is a system folder. */
export type FolderKind = "trade" | "day" | "recap" | "backtest" | "free" | "custom";

export interface NoteFolderRow {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly kind: FolderKind;
  /** System folders cannot be renamed or deleted. */
  readonly system: boolean;
  readonly sort: number;
  /** `templates.id` applied to a new note in this folder. */
  readonly defaultTemplateId: string | null;
}

export interface NoteRow {
  readonly id: string;
  readonly userId: string;
  readonly folderId: string;
  readonly title: string;
  /** Set on trade notes. */
  readonly tradeId: string | null;
  /** Set on day and recap notes: the `daily_entries` row they belong to. */
  readonly dailyEntryId: string | null;
  /** UK calendar date, YYYY-MM-DD. */
  readonly date: string;
  readonly favorite: boolean;
  readonly deletedAt: string | null;
  /** The body: a structured review, an unfilled template, or nothing yet. */
  readonly body: { readonly kind: "review" } | { readonly kind: "template"; readonly templateId: string } | { readonly kind: "empty" };
  /** Lab only: shown with a "Sample" label because its content is not Ikram's. */
  readonly sample: boolean;
}

export interface TemplateRow {
  readonly id: string;
  readonly userId: string;
  readonly name: string;
  readonly source: string;
  readonly body: string;
}

export interface DailyEntryRow {
  readonly id: string;
  readonly userId: string;
  readonly accountId: string;
  /** UK calendar date, YYYY-MM-DD. */
  readonly date: string;
  /** The plan memo; null = the Pre-Market Bias Memo template, unfilled. */
  readonly memo: string | null;
  /** Finish my day: Session review text, mood, sleep, confidence (1–10). Not in the fixtures. */
  readonly recap: string | null;
  readonly mood: number | null;
  readonly sleep: number | null;
  readonly confidence: number | null;
  /** The plan's FIRST-saved time (Q72: never the last edit). Only known in the fixtures for 19 Nov, 07:12. */
  readonly planDoneAt: string | null;
  /** Finish my day. The fixtures give no times, so a finished past day carries its date alone. Null = not finished. */
  readonly finishedAt: string | null;
}

// ---------- Seed rows ----------

export const TEMPLATES: readonly TemplateRow[] = NOTE_TEMPLATES.map((t) => ({ id: t.id, userId: LAB_USER_ID, name: t.name, source: t.source, body: t.body }));

const DEFAULT_TEMPLATE: Partial<Record<FolderKind, string>> = {
  day: NOTE_TEMPLATES.find((t) => t.folder === "day" && t.isDefault)?.id,
  trade: NOTE_TEMPLATES.find((t) => t.folder === "trade" && t.isDefault)?.id,
};

const folder = (id: string, name: string, kind: FolderKind, sort: number): NoteFolderRow => ({
  id,
  userId: LAB_USER_ID,
  name,
  kind,
  system: kind !== "custom",
  sort,
  defaultTemplateId: DEFAULT_TEMPLATE[kind] ?? null,
});

/** TradeZella's system folders (feature-parity "Note folders"); Backtesting waits for Phase 6. */
export const FOLDERS: readonly NoteFolderRow[] = [
  folder("trade-notes", "Trade Notes", "trade", 1),
  folder("daily-journal", "Daily Journal", "day", 2),
  folder("sessions-recap", "Sessions Recap", "recap", 3),
  folder("my-notes", "My notes", "free", 4),
];

const iso = (dom: number) => `2026-11-${String(dom).padStart(2, "0")}`;
const domOf = (t: FixtureTrade) => Number(t.day.split(" ")[0]);

/** Journaled (finished) days (fixtures.md): every trading day before today plus 4 and 10 Nov. Today counts once finished (Q8). */
export const JOURNALED_DAYS: readonly number[] = [...new Set([...FIXTURE_TRADES.map(domOf), ...JOURNALED_NO_TRADE_DAYS])]
  .filter((d) => d < FIXTURE_TODAY)
  .sort((a, b) => a - b);

const entry = (dom: number, finished: boolean, planDoneAt: string | null): DailyEntryRow => ({
  id: `day-${dom}`,
  userId: LAB_USER_ID,
  accountId: LAB_ACCOUNT_ID,
  date: iso(dom),
  memo: null,
  recap: null,
  mood: null,
  sleep: null,
  confidence: null,
  planDoneAt,
  finishedAt: finished ? iso(dom) : null,
});

/**
 * One entry per journaled day, plus today: the 19 Nov plan was done at 07:12 with the memo
 * template, unfilled (fixtures.md), and the day is not finished yet.
 */
export const DAILY_ENTRIES: readonly DailyEntryRow[] = [
  ...JOURNALED_DAYS.map((dom) => entry(dom, true, null)),
  entry(FIXTURE_TODAY, false, `${iso(FIXTURE_TODAY)}T07:12`),
];
export const isFinished = (e: DailyEntryRow) => e.finishedAt !== null;

const longDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const MONTH = { Oct: 10, Nov: 11 } as const;
const tradeDate = (t: TradePageData) => {
  const [d, m] = t.day.split(" ") as [string, keyof typeof MONTH];
  return `2026-${String(MONTH[m]).padStart(2, "0")}-${d.padStart(2, "0")}`;
};

/**
 * Every trade has a trade note, as in TradeZella. A reviewed trade's note holds the structured
 * review; an unreviewed one (19 Nov) is an empty draft until a template or the review fills it.
 */
export const NOTES: readonly NoteRow[] = [
  ...TRADE_PAGES.map((t) => ({
    id: `trade-${t.slug}`,
    userId: LAB_USER_ID,
    folderId: "trade-notes",
    title: `${t.pair} · ${longDate(tradeDate(t))}`,
    tradeId: t.slug,
    dailyEntryId: null,
    date: tradeDate(t),
    favorite: false,
    deletedAt: null,
    body: t.grades !== null ? { kind: "review" as const } : { kind: "empty" as const },
    sample: false,
  })),
  ...DAILY_ENTRIES.map((e) => ({
    id: `journal-${e.date}`,
    userId: LAB_USER_ID,
    folderId: "daily-journal",
    title: longDate(e.date),
    tradeId: null,
    dailyEntryId: e.id,
    date: e.date,
    favorite: false,
    deletedAt: null,
    body: { kind: "template" as const, templateId: "memo" },
    sample: true,
  })),
  ...DAILY_ENTRIES.filter(isFinished).map((e) => ({
    id: `recap-${e.date}`,
    userId: LAB_USER_ID,
    folderId: "sessions-recap",
    title: longDate(e.date),
    tradeId: null,
    dailyEntryId: e.id,
    date: e.date,
    favorite: false,
    deletedAt: null,
    body: { kind: "empty" as const },
    sample: true,
  })),
];

// ---------- Queries ----------

export type FolderView = "all" | "favorites" | "trash" | FolderKind | (string & {});

const live = (n: NoteRow) => n.deletedAt === null;
const folderOf = (n: NoteRow) => FOLDERS.find((f) => f.id === n.folderId)!;

/** Notes in a folder or a smart folder, newest first. */
export function notesIn(view: FolderView, notes: readonly NoteRow[] = NOTES): NoteRow[] {
  const picked =
    view === "all"
      ? notes.filter(live)
      : view === "favorites"
        ? notes.filter((n) => live(n) && n.favorite)
        : view === "trash"
          ? notes.filter((n) => !live(n))
          : notes.filter((n) => live(n) && (n.folderId === view || folderOf(n).kind === view));
  return [...picked].sort((a, b) => (a.date === b.date ? a.id.localeCompare(b.id) : a.date < b.date ? 1 : -1));
}

/** Folder counts, all derived from the rows. */
export function folderCounts(notes: readonly NoteRow[] = NOTES) {
  return {
    all: notesIn("all", notes).length,
    favorites: notesIn("favorites", notes).length,
    trash: notesIn("trash", notes).length,
    ...Object.fromEntries(FOLDERS.map((f) => [f.id, notesIn(f.id, notes).length])),
  } as Record<string, number>;
}

/** Words a note is found by: its title, and for a trade note the pair, model, setup and tags. */
function searchText(n: NoteRow): string {
  const t = n.tradeId ? TRADE_PAGES.find((x) => x.slug === n.tradeId) : undefined;
  return [n.title, t?.pair, t?.model, t?.setup, t?.direction, ...(t?.tags.map((g) => g.value) ?? [])].filter(Boolean).join(" ").toLowerCase();
}

export function searchNotes(query: string, notes: readonly NoteRow[]): NoteRow[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.length ? notes.filter((n) => words.every((w) => searchText(n).includes(w))) : [...notes];
}

export const noteById = (id: string) => NOTES.find((n) => n.id === id);
export const tradeOf = (n: NoteRow) => (n.tradeId ? TRADE_PAGES.find((t) => t.slug === n.tradeId) : undefined);
export const entryOf = (n: NoteRow) => (n.dailyEntryId ? DAILY_ENTRIES.find((e) => e.id === n.dailyEntryId) : undefined);

/** The fixture trades opened on a note's date (all are intraday, so this is also the close date). */
export const tradesOn = (date: string) => FIXTURE_TRADES.filter((t) => iso(domOf(t)) === date);

// ---------- Display values (privacy applied here) ----------

export interface Figure {
  readonly label: string;
  readonly value: string;
  readonly tone: "win" | "loss" | "breakeven" | "neutral";
  /** Shown as a tooltip: what the figure is measured against. */
  readonly hint?: string;
  /** Prices, pips and lots are shown in mono. */
  readonly mono?: boolean;
}

const toneOf = (v: number): Figure["tone"] => (v > 0 ? "win" : v < 0 ? "loss" : "neutral");
/** Pips are gross, so they colour by sign, on the value as shown: 0.0 has no colour. */
const pipTone = (pips: number) => toneOf(roundTo(pips, 1));
/** A net figure follows the result (±0.1R is breakeven), so a small negative is never coloured as a loss. */
const netTone = (r: number): Figure["tone"] => resultOf(r);
const hidden = (mode: ViewMode) => mode === "privacy";
const ctx = { startingBalance: STARTING_BALANCE };

/**
 * One result in the view mode. R mode falls back to $ when the trade has no R (12 Oct, as on the
 * Trade page); privacy then falls back to gross pips, so money never shows.
 */
function resultIn(amount: Amount, hasR: boolean, mode: ViewMode, hasBalance = true): { value: string; tone: Figure["tone"]; unit: string } {
  if (mode === "pips" || (hidden(mode) && !hasR)) {
    return { value: unitFor("pips").full(amount.pips), tone: pipTone(amount.pips), unit: "gross pips" };
  }
  // A trade outside the fixture account has no balance for % (as on the Trade page), so % falls back to $.
  if (mode === "currency" || (mode === "r" && !hasR) || (mode === "percent" && !hasBalance)) {
    return { value: formatUsd(amount.usd), tone: hasR ? netTone(amount.r) : "neutral", unit: "$" };
  }
  if (mode === "percent") {
    const pct = (amount.usd / ctx.startingBalance) * 100;
    return { value: unitFor("percent").full(pct), tone: hasR ? netTone(amount.r) : "neutral", unit: "% of starting balance" };
  }
  return { value: formatR(amount.r), tone: hasR ? netTone(amount.r) : "neutral", unit: "R" };
}

/** A trade note's result for the list and the strip's hero. */
export function tradeResult(t: TradePageData, mode: ViewMode) {
  const a = amountsOf(t);
  return resultIn(a, a.hasR, mode, !t.outsideMonth);
}

/** The trade note's stats strip (TradeZella `e93bf549`): hero plus figures, masked in privacy. */
export function tradeStrip(t: TradePageData, mode: ViewMode): { hero: ReturnType<typeof tradeResult>; figures: Figure[] } {
  const a = amountsOf(t);
  const roi = netRoiPct(t);
  const money = (v: number, opts?: { signed?: boolean }) => (hidden(mode) ? MASK : formatUsd(v, opts));
  const hero = tradeResult(t, mode);
  return {
    hero,
    figures: [
      // Net R once: as the hero in R and privacy modes, else as a figure.
      ...(hero.unit === "R" ? [] : [{ label: "Net R", value: a.hasR ? formatR(a.r) : "No R", tone: a.hasR ? netTone(a.r) : ("neutral" as const) }]),
      { label: "Gross pips", value: unitFor("pips").full(t.pips), tone: pipTone(t.pips), mono: true },
      { label: "Lots", value: hidden(mode) ? MASK : t.lots.toFixed(2), tone: "neutral", mono: true },
      { label: "Commission", value: hidden(mode) ? MASK : `−${formatUsd(t.commission, { signed: false })}`, tone: "neutral" },
      { label: "Gross P&L", value: money(t.gross), tone: hidden(mode) ? "neutral" : toneOf(t.gross) },
      {
        label: "Net ROI",
        value: hidden(mode) || roi === null ? (roi === null ? "—" : MASK) : unitFor("percent").full(roi),
        tone: hidden(mode) || roi === null ? "neutral" : a.hasR ? netTone(a.r) : "neutral",
        hint: roi === null ? "No account balance for this trade (outside the fixture account)." : "Net ÷ the account balance before the trade.",
      },
    ],
  };
}

export interface DayStrip {
  readonly hero: ReturnType<typeof tradeResult> | null;
  readonly trades: number;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  /** Day result on the summed net R, ±0.1R (Q46); null with no trades. */
  readonly result: TradeResult | null;
  readonly figures: Figure[];
}

/** A day note's strip: the day's summed net in the view mode, W / BE / L and the day result. */
export function dayStrip(date: string, mode: ViewMode): DayStrip {
  const trades = tradesOn(date);
  const results = trades.map((t) => resultOf(t.r));
  const amount = sumAmounts(trades.map((t) => ({ r: t.r, usd: t.net, pips: t.pips })));
  const gross = trades.reduce((s, t) => s + t.gross, 0);
  const hero = trades.length ? resultIn(amount, true, mode) : null;
  return {
    hero,
    trades: trades.length,
    wins: results.filter((r) => r === "win").length,
    breakevens: results.filter((r) => r === "breakeven").length,
    losses: results.filter((r) => r === "loss").length,
    result: trades.length ? dayResult(trades.map((t) => t.r)) : null,
    figures: trades.length
      ? [
          ...(hero?.unit === "R" ? [] : [{ label: "Net R", value: formatR(amount.r), tone: netTone(amount.r) }]),
          { label: "Gross pips", value: unitFor("pips").full(amount.pips), tone: pipTone(amount.pips), mono: true },
          { label: "Lots", value: hidden(mode) ? MASK : trades.reduce((s, t) => s + t.lots, 0).toFixed(2), tone: "neutral", mono: true },
          { label: "Gross P&L", value: hidden(mode) ? MASK : formatUsd(gross), tone: hidden(mode) ? "neutral" : toneOf(gross) },
        ]
      : [],
  };
}

/** The list line under a note's title: the trade or day result in the view mode. */
export function noteResult(n: NoteRow, mode: ViewMode) {
  const t = tradeOf(n);
  if (t) return tradeResult(t, mode);
  return dayStrip(n.date, mode).hero;
}

export { MEMO_TEMPLATE_BODY, slugOf };

// ---------- Review levels (design-direction §3: one source of truth) ----------

export type LegacyIssue = "note-stop-not-on-trade" | "note-target-differs";

export interface ReviewLevels {
  readonly entry: number;
  /** The trade's stop field when it is usable; null shows the No stop flag. */
  readonly stop: number | null;
  readonly target: number;
  /** Levels an older review note typed by hand, shown only as a labelled legacy line. */
  readonly legacy: { readonly stop: number; readonly target: number; readonly issues: readonly LegacyIssue[] } | null;
}

/** A No stop or Data quality flag is still open on the trade, so it cannot show the A+ laurel (Q80). */
export function hasUnresolvedDataFlag(t: TradePageData): boolean {
  return t.rResult.kind !== "ok" || (t.excursion?.issues.length ?? 0) > 0 || (reviewLevels(t).legacy?.issues.length ?? 0) > 0;
}

/** Stop and target come from the trade fields only; a review note's own levels are never used. */
export function reviewLevels(t: TradePageData): ReviewLevels {
  const stop = t.rResult.kind === "ok" ? t.stopField : null;
  const legacy = t.noteLevels
    ? {
        stop: t.noteLevels.stop,
        target: t.noteLevels.target,
        issues: [
          ...(t.noteLevels.stop !== t.stopField ? (["note-stop-not-on-trade"] as const) : []),
          ...(t.noteLevels.target !== t.targetField ? (["note-target-differs"] as const) : []),
        ],
      }
    : null;
  return { entry: t.entry, stop, target: t.targetField, legacy };
}
