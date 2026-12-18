"use client";

import { attachmentFileProblem, deriveEntry, instrumentSpec, MAX_PARTIALS, PIP_VALUE_DEFAULT_CURRENCY, instrumentWords, isOverRiskCap, parseWallTime, quickEntryForm, quickExcursionCheck, type CurrencyRates, type ExitReason, type Instrument, type QuickEntryRow, type TradingSettings } from "@chartemis/core";
import { EXIT_REASON_WORDS } from "@/lib/backtest/exit-words";
import { noRateText, sizingKindText } from "@/lib/backtest/quick-words";
import { HelpCircle, ImageIcon, Plus, TriangleAlert, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { isTypingTarget } from "@/components/grading/keys";
import { RValue } from "@/components/r-value";
import { ShortcutSheet } from "@/components/shell/shortcut-sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { MASK, useViewMode } from "@/lib/view-mode";
import { sizeLabels } from "@/components/trade/size-labels";
import { Fig } from "./backtest-lab";
import { nextDate, nextMarketDay } from "@/lib/backtest/market-day";
import { completePrice, readPrice, typoChecks, usualStopDistance } from "./price-entry";

/**
 * The quick-entry row (Phase 6A lab, live in 6B-ii): keyboard first for bar replay. Focus starts in
 * the row; the market date carries on from the last trade; open and close are HH:MM in the session's
 * chart zone (else yours, 0032), and N puts the close on the next day; B and S set the side. Each problem
 * shows on its own field once a typed value is left or Save is pressed, and Save moves focus there.
 *
 * V1.2 P1: T, L and E exit at the target, the stop or entry, and the reason is stored (0032); a price
 * typed with fewer digits than the last entry is completed from it ("620" → "1.08620"); "+ Partial"
 * adds an exit before the last (a % of the size, a price, a time); a screenshot pasted or dropped on the
 * row is held and uploaded once the trade is saved. Tab skips Next market day, Next day and Side (D, N,
 * B and S set them). A completed price shows beside its label, and a likely typo (`typoChecks`) makes
 * Save ask once. Esc on a partial line drops that line.
 *
 * With `persist` (the app): Enter saves the trade and opens its grading, which returns to the session;
 * Shift+Enter saves it to grade later and starts a fresh row on the same date, with Undo. Without it
 * (the lab) nothing is saved and the row says what would happen.
 *
 * Esc clears the row (its date, side and pair stay), with Restore; it never saves (Q191, Ikram 8 Dec
 * 2026: Esc cancels everywhere else in the app).
 */

export const BACKTEST_KEYS: readonly (readonly [string, string])[] = [
  ["B", "Long"],
  ["S", "Short"],
  ["N", "Close on next day"],
  ["D", "Next market day (weekends skipped)"],
  ["T", "Exit at target"],
  ["L", "Exit at stop"],
  ["E", "Exit at entry"],
  ["Enter", "Save and grade"],
  ["Shift+Enter", "Save, grade later"],
  ["Esc", "Clear row (or remove partial / MAE line)"],
  ["?", "Show or hide these keys"],
];

export type QuickSaveResult = { readonly ok: true; readonly id: string; readonly rev: number; readonly note?: string } | { readonly ok: false; readonly message: string };

export interface EntryRowPersist {
  readonly save: (symbol: string, row: QuickEntryRow, id: string) => Promise<QuickSaveResult>;
  readonly undo: (id: string, rev: number) => Promise<QuickSaveResult>;
  /** Saved with Enter: open its grading. */
  readonly grade: (id: string) => void;
  /** Grading opens in a drawer over this page (V1.2 P1): the row starts the next trade at once. */
  readonly gradeInPlace?: boolean;
  readonly setGradePending?: (pending: boolean) => void;
  readonly maskResults?: boolean;
  /** Saved with Esc, or undone: the session's list and strip read again. */
  readonly refresh: () => void;
  /** Where the market date is kept between rows in this tab (per session); the last entry beside it. */
  readonly dateKey: string;
  /** Uploads the row's screenshot onto the saved trade (V1.2 P1). */
  readonly attach?: (tradeId: string, file: File) => Promise<{ readonly ok: true } | { readonly ok: false; readonly message: string }>;
  /** A trade saved: its pair and close, as a wall time in the row's zone (the bookmark offers to move there, N06). */
  readonly onSaved?: (saved: { readonly symbol: string; readonly closeAt: string }) => void;
}

/** A bookmark resumed into the row (N06): the date, open time and pair. `n` changes on each Resume. Never saves. */
export interface EntryRowResume {
  readonly n: number;
  readonly date: string;
  readonly open: string;
  readonly symbol: string | null;
}

export interface EntryRowProps {
  readonly startDate: string;
  /** Prices and times to start from (the lab's sample row). */
  readonly start?: QuickEntryRow;
  readonly sizing: { readonly riskPct: number | null; readonly commissionPerLot: number | null; readonly rates?: CurrencyRates };
  /** The account's balance just before a trade opening at this instant (ms), or null when unknown. */
  readonly balanceAt: (at: number) => number | null;
  readonly riskCapPct: number | null;
  readonly instruments: readonly Instrument[];
  readonly defaultSymbol: string | null;
  readonly settings: TradingSettings;
  readonly accountCurrency: string;
  readonly moneySymbol: string;
  readonly sessionRange: { readonly from: string; readonly to: string; readonly label: string };
  readonly persist?: EntryRowPersist;
  /** Edit session, opened on its rates. */
  readonly editHref?: string;
  /** The zone the chart shows (0032): the row's times are read in it. Null = yours. */
  readonly chartZone?: string | null;
  /** Opens Add an instrument (V1.2 P1); absent in the lab. */
  readonly onAddInstrument?: () => void;
  /** An instrument just added: the row switches to it (the row's typed values stay). */
  readonly preferSymbol?: string | null;
  /** The session's trades' open instants (ms): a save names its trade number in replay order (V1.2 P2-b). */
  readonly opens?: readonly number[];
  /** Earlier stop distances on each pair in this session, for the stop-size check. */
  readonly stopDistances?: Readonly<Record<string, readonly number[]>>;
  /** Edit session, opened on its chart time zone. */
  readonly zoneHref?: string;
  /** Fills the row from the session's bookmark (N06); focus moves to Entry. */
  readonly resume?: EntryRowResume | null;
}


type FieldKey = "date" | "open" | "close" | "entry" | "stop" | "target" | "exit";
const FIELD_ORDER: readonly FieldKey[] = ["date", "open", "close", "entry", "stop", "target", "exit"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A price to the instrument's decimals (one more than its pip), as a platform shows it. */
const decimalsOf = (pipSize: number) => Math.min(8, Math.max(0, Math.round(-Math.log10(pipSize)) + 1));
const HHMM = /^([01]?\d|2[0-3]):?([0-5]\d)$/;
/** "0820", "8:20" or "08:20" → "08:20"; null when it doesn't read as a time. */
const readTime = (s: string): string | null => {
  const m = HHMM.exec(s.trim());
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
};

interface PartialRow {
  pct: string;
  price: string;
  time: string;
}

interface RowState {
  date: string;
  open: string;
  close: string;
  nextDay: boolean;
  direction: "long" | "short";
  entry: string;
  stop: string;
  target: string;
  exit: string;
  /** How the last exit happened: T, L, E or typed (0032); null until an exit is set. */
  exitReason: ExitReason | null;
  partials: readonly PartialRow[];
  /** The worst and best prices reached while open (audit P0-7), or null when not recorded. */
  excursion: { readonly mae: string; readonly mfe: string } | null;
}

/** The field an exit key copies, and the reason it stores. */
const EXIT_KEYS = { t: "target", l: "stop", e: "entry" } as const;
const SOURCE_REASON = { target: "target", stop: "stop", entry: "entry" } as const;
const REASON_LABEL = EXIT_REASON_WORDS;


/** One problem per field, in the row's words; the first one in the row is the one Save moves to. */
function rowProblems(row: RowState): Partial<Record<FieldKey, string>> {
  const p: Partial<Record<FieldKey, string>> = {};
  if (!DATE.test(row.date)) p.date = "Pick the market date.";
  const open = readTime(row.open);
  const close = readTime(row.close);
  if (!open) p.open = "Type the open as HH:MM, e.g. 08:20.";
  if (!close) p.close = "Type the close as HH:MM, e.g. 10:05.";
  else if (open && !row.nextDay && close < open) p.close = "The close is before the open. Held past midnight? Turn on Next day.";
  const entry = readPrice(row.entry);
  const stop = readPrice(row.stop);
  const target = readPrice(row.target);
  const exit = readPrice(row.exit);
  const bad = "Type a price with a dot for decimals, e.g. 1.08620.";
  if (entry === null) p.entry = "Type the entry price.";
  else if (entry === "bad") p.entry = bad;
  if (stop === null) p.stop = "Type the stop.";
  else if (stop === "bad") p.stop = bad;
  else if (typeof entry === "number" && (row.direction === "long" ? stop >= entry : stop <= entry)) p.stop = "The stop must sit on the loss side of entry.";
  if (target === "bad") p.target = bad;
  if (exit === null) p.exit = "Type the exit price, or pick Exit at: Target, Stop or Entry.";
  else if (exit === "bad") p.exit = bad;
  return p;
}

/** Warnings that never block Save: a target on the loss side. */
function rowWarnings(row: RowState): string[] {
  const entry = readPrice(row.entry);
  if (typeof entry !== "number") return [];
  const target = readPrice(row.target);
  return typeof target === "number" && (row.direction === "long" ? target <= entry : target >= entry) ? ["The target sits on the loss side of entry, so planned R is left out."] : [];
}


/**
 * The MAE / MFE line's problem (audit P0-7), or null: both prices, each readable, and Q6 on every fill
 * (Q128: a typed MAE/MFE that breaks it can't be saved). Checked only once the row's prices read.
 */
function excursionProblemOf(row: RowState): string | null {
  const x = row.excursion;
  if (!x) return null;
  const mae = readPrice(x.mae);
  const mfe = readPrice(x.mfe);
  if (mae === null || mfe === null) return "Type both MAE and MFE, or remove the line.";
  if (mae === "bad" || mfe === "bad") return "Type a price with a dot for decimals, e.g. 1.08620.";
  const entry = readPrice(row.entry);
  const exit = readPrice(row.exit);
  const partials = row.partials.map((p) => readPrice(p.price));
  if (typeof entry !== "number" || typeof exit !== "number" || partials.some((p) => typeof p !== "number")) return null;
  const check = quickExcursionCheck({ openTime: "", closeTime: "", direction: row.direction, entry, stop: null, target: null, exit, partials: partials.map((price) => ({ pct: 1, price: price as number, time: "" })), excursion: { mae, mfe } });
  if (!check || check.ok) return null;
  const loss = row.direction === "long" ? "at or below" : "at or above";
  const gain = row.direction === "long" ? "at or above" : "at or below";
  return check.issues.some((i) => i.startsWith("mae"))
    ? `MAE is the worst price reached: ${loss} the entry and every exit.`
    : `MFE is the best price reached: ${gain} the entry and every exit.`;
}

/** One problem per partial line (null when it reads), then one for all of them together. */
type PartialField = "pct" | "price" | "time";
function partialProblems(row: RowState): { readonly lines: readonly (string | null)[]; readonly fields: readonly (PartialField | null)[]; readonly total: string | null } {
  const open = readTime(row.open);
  const close = readTime(row.close);
  const checked = row.partials.map((x): [string, PartialField] | null => {
    const pct = Number(x.pct.trim().replace(",", "."));
    if (!x.pct.trim() || !Number.isFinite(pct) || pct <= 0 || pct >= 100) return ["Type the % of the position closed here, above 0 and below 100.", "pct"];
    const price = readPrice(x.price);
    if (typeof price !== "number") return ["Type the partial exit's price.", "price"];
    const t = readTime(x.time);
    if (!t) return ["Type the partial exit's time as HH:MM.", "time"];
    if (open && close) {
      // Held a day or more: a time from the open's to the close's clock fits either day, so it can't be told apart.
      if (row.nextDay && close >= open && t >= open && t <= close) return [`Held over a day: ${t} could be either day. Log this trade's partial exits in Add trade.`, "time"];
      const at = partialAt(row, t);
      const from = `${row.date}T${open}`;
      const to = `${row.nextDay ? nextDate(row.date) : row.date}T${close}`;
      if (at < from || at > to) return ["A partial exit falls between the open and the close.", "time"];
    }
    return null;
  });
  const sum = row.partials.reduce((a, x) => a + (Number(x.pct.trim().replace(",", ".")) || 0), 0);
  return { lines: checked.map((c) => c?.[0] ?? null), fields: checked.map((c) => c?.[1] ?? null), total: row.partials.length && sum >= 100 - 1e-9 ? "Partials together must close less than 100%: the rest closes at the exit." : null };
}

/** A partial's wall time: on the open's day, or the close's when the trade is held overnight and it is earlier. */
function partialAt(row: RowState, hhmm: string): string {
  const open = readTime(row.open);
  return `${row.nextDay && open && hhmm < open ? nextDate(row.date) : row.date}T${hhmm}`;
}

/** "2026-03-25" → "Wed 25 Mar", as the session's trade list writes dates. */
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const noSubscribe = () => () => {};
const stored = (key: string | undefined, ok: RegExp): string | null => {
  if (!key || typeof window === "undefined") return null;
  try {
    const v = window.sessionStorage.getItem(key);
    return v && ok.test(v) ? v : null;
  } catch {
    return null;
  }
};
const PRICE_TEXT = /^\d+(\.\d+)?$/;
/** "America/New_York" → "New York", as the session form names zones. */
const zoneName = (z: string) => (z === "UTC" ? "UTC" : (z.split("/").pop() ?? z).replace(/_/g, " "));

export function EntryRow({ startDate, start, sizing: session, balanceAt, riskCapPct, instruments, defaultSymbol, settings, accountCurrency, moneySymbol, sessionRange, persist, editHref, chartZone = null, onAddInstrument, preferSymbol = null, zoneHref, opens = [], stopDistances, resume = null }: EntryRowProps) {
  // Privacy hides money and size here too, as on Add trade (Q49).
  const privacy = useViewMode((m) => m.mode) === "privacy";
  const [picked, setSymbol] = useState<string | null>(null);
  const preferred = preferSymbol && instruments.some((i) => i.symbol === preferSymbol) ? preferSymbol : null;
  const symbol = picked ?? preferred ?? defaultSymbol ?? (instruments.length === 1 ? instruments[0]!.symbol : null);
  const instrument = instruments.find((i) => i.symbol === symbol) ?? null;
  // V1.2 P0-4: an instrument valued in another currency with no session rate can't be sized or costed.
  // Said before a row is typed, not after (ux-review V1.2 PR 2).
  const valueCurrency = (instrument?.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  const needsRate = !!instrument && valueCurrency !== accountCurrency.toUpperCase() && !(session.rates && Object.hasOwn(session.rates, valueCurrency));
  const rateLink = useRef<HTMLAnchorElement>(null);
  const decimals = decimalsOf(instrument?.pipSize ?? 0.0001);
  const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "" : v.toFixed(decimals));
  const blank = (date: string, direction: "long" | "short"): RowState => ({ date, open: "", close: "", nextDay: false, direction, entry: "", stop: "", target: "", exit: "", exitReason: null, partials: [], excursion: null });
  const [typed, setRow] = useState<RowState>(() =>
    start
      ? {
          date: start.openTime.slice(0, 10),
          open: start.openTime.slice(11, 16),
          close: start.closeTime.slice(11, 16),
          nextDay: start.closeTime.slice(0, 10) > start.openTime.slice(0, 10),
          direction: start.direction,
          entry: fmt(start.entry),
          stop: fmt(start.stop),
          target: fmt(start.target),
          exit: fmt(start.exit),
          exitReason: start.exitReason ?? (start.exit !== null ? "manual" : null),
          partials: (start.partials ?? []).map((x) => ({ pct: String(x.pct), price: fmt(x.price), time: x.time.slice(11, 16) })),
          excursion: start.excursion ? { mae: fmt(start.excursion.mae), mfe: fmt(start.excursion.mfe) } : null,
        }
      : blank("", "long"),
  );
  const [touched, setTouched] = useState<ReadonlySet<FieldKey>>(new Set());
  // Save pressed once: partial lines show their problems from then on.
  const [tried, setTried] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [last, setLast] = useState<{ id: string; rev: number } | null>(null);
  const [busy, setBusy] = useState(false);
  // The row's trade id, made on its first Save so a retried save stays one trade (save_trade is idempotent on it).
  const rowId = useRef<string | null>(null);
  const savedOpens = useRef<number[]>([]);
  const id = useId();
  const refs = useRef<Partial<Record<FieldKey | "symbol", HTMLElement | null>>>({});
  // The row's times are as the chart shows them (0032); session and window still follow your zone.
  const zone = chartZone ?? settings.timeZone;
  const [shot, setShot] = useState<File | null>(null);
  // Q191: what Esc cleared, until Restore, a save or the next change.
  const [cleared, setCleared] = useState<{ row: RowState; shot: File | null } | null>(null);
  // The typo check asked about these prices once; Save again keeps them.
  const [askedTypo, setAskedTypo] = useState<string | null>(null);
  // Partial lines left once: their problems show from then on, as the row's fields do.
  const [leftLines, setLeftLines] = useState<ReadonlySet<number>>(new Set());
  const [leftExcursion, setLeftExcursion] = useState(false);
  const section = useRef<HTMLElement>(null);
  // Focus to move after the next render (a line added or removed, a screenshot removed).
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const sel = focusNext.current;
    if (!sel) return;
    focusNext.current = null;
    (section.current?.querySelector(sel) as HTMLElement | null)?.focus();
  });

  // The market date carries on from the last row saved in this tab (none on the server, so no
  // hydration mismatch); a date picked in the row wins. The last entry, for completing prices, too.
  const storedDate = useSyncExternalStore(noSubscribe, () => stored(persist?.dateKey, DATE), () => null);
  // Per instrument: a EUR/USD entry never completes a USD/JPY price (rules-auditor).
  const storedPrice = useSyncExternalStore(noSubscribe, () => stored(persist && symbol ? `${persist.dateKey}:entry:${symbol}` : undefined, PRICE_TEXT), () => null);
  const [savedPrices, setSavedPrices] = useState<Readonly<Record<string, string>>>({});
  const prefix = (symbol ? savedPrices[symbol] : undefined) ?? storedPrice ?? (start?.entry && symbol === (defaultSymbol ?? symbol) ? fmt(start.entry) : null);
  const shownRow: RowState = { ...typed, date: typed.date || storedDate || startDate };
  // Prices as they will be read: a short one completed from the last entry.
  const row: RowState = {
    ...shownRow,
    entry: completePrice(shownRow.entry, prefix),
    stop: completePrice(shownRow.stop, prefix),
    target: completePrice(shownRow.target, prefix),
    exit: completePrice(shownRow.exit, prefix),
    partials: shownRow.partials.map((x) => ({ ...x, price: completePrice(x.price, prefix) })),
    excursion: shownRow.excursion ? { mae: completePrice(shownRow.excursion.mae, prefix), mfe: completePrice(shownRow.excursion.mfe, prefix) } : null,
  };

  const problems = rowProblems(row);
  const usualDistance = instrument ? usualStopDistance(stopDistances?.[instrument.symbol] ?? []) : null;
  const typos = typoChecks(
    shownRow,
    row,
    prefix,
    instrument && usualDistance !== null
      ? { distance: usualDistance, stepSize: instrument.pipSize, steps: instrumentWords(instrument).steps, label: instrument.label }
      : null,
  );
  const typoKey = typos.map((t) => t.text).join("|");
  const partial = partialProblems(row);
  const partialsOk = partial.lines.every((x) => x === null) && partial.total === null;
  const restPct = 100 - shownRow.partials.reduce((t, x) => t + (Number(x.pct.trim().replace(",", ".")) || 0), 0);
  const shown = (k: FieldKey) => (touched.has(k) ? problems[k] : undefined);
  const excursionProblem = excursionProblemOf(row);
  const ok = Object.keys(problems).length === 0 && partialsOk && instrument !== null;
  const closeDate = row.nextDay ? nextDate(row.date) : row.date;
  const input: QuickEntryRow | null = ok
    ? {
        openTime: `${row.date}T${readTime(row.open)}`,
        closeTime: `${closeDate}T${readTime(row.close)}`,
        direction: row.direction,
        entry: readPrice(row.entry) as number,
        stop: readPrice(row.stop) as number,
        target: (readPrice(row.target) as number | null) ?? null,
        exit: readPrice(row.exit) as number,
        partials: row.partials.map((x) => ({ pct: Number(x.pct.trim().replace(",", ".")), price: readPrice(x.price) as number, time: partialAt(row, readTime(x.time)!) })),
        exitReason: row.exitReason,
        ...(row.excursion && !excursionProblem ? { excursion: { mae: readPrice(row.excursion.mae) as number, mfe: readPrice(row.excursion.mfe) as number } } : {}),
      }
    : null;
  const opened = input ? parseWallTime(input.openTime, zone) : null;
  const balance = opened?.ok ? balanceAt(opened.at.getTime()) : null;
  const q = input && instrument ? quickEntryForm(input, session, { instrument, accountCurrency, balance }) : null;
  const d = q?.form ? deriveEntry(q.form, { accountCurrency, settings, rates: session.rates, readZone: zone }) : null;
  const words = instrument ? instrumentWords(instrument) : null;
  const sizing = q?.sizing ?? null;
  // As grading decides it (Q120: exactly on the cap is within it).
  const overCap = sizing ? isOverRiskCap(sizing.riskPct, riskCapPct) : false;
  // A time that doesn't exist in your zone (the spring-forward hour) can't be saved.
  const closed = input ? parseWallTime(input.closeTime, zone) : null;
  const clockProblem = (opened && !opened.ok) || (closed && !closed.ok) ? `${opened && !opened.ok ? "The open" : "The close"} falls in the hour skipped by a clock change in ${zone}. Pick another minute.` : null;
  const outOfRange = DATE.test(row.date) && (row.date < sessionRange.from || row.date > sessionRange.to);
  const targetWarning = rowWarnings(row)[0] ?? null;
  const money = (v: number) => (privacy ? MASK : `${moneySymbol}${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  // Q185: above the session's risk % (even at 0.01 lot) still saves; only above your cap is it a Rule break.
  const riskNote = (z: NonNullable<typeof sizing>) => {
    const pct = `${z.riskPct.toFixed(2)}%`;
    const least = instrument && words ? words.size(instrumentSpec(instrument).minSize) : "the smallest size";
    const first = z.aboveSessionRisk ? `Even ${least} risks ${pct}, above the session's ${session.riskPct}%.` : `This size risks ${pct}.`;
    return overCap ? `${first} That is above your ${riskCapPct}% cap, so it saves and its grade will read Rule break.` : `${first} It still saves.`;
  };

  const change = (k: Exclude<keyof RowState, "nextDay" | "direction" | "exitReason" | "partials">, v: string) => {
    setCleared(null);
    setRow((r) => {
      // An exit set by T, L or E follows its price; typing the exit makes it your own.
      if (k === "exit") return { ...r, exit: v, exitReason: v.trim() ? "manual" : null };
      if ((k === "entry" || k === "stop" || k === "target") && r.exitReason === SOURCE_REASON[k]) return { ...r, [k]: v, exit: v };
      return { ...r, [k]: v };
    });
    setStatus(null);
    setFailed(null);
  };
  /** Exit at the target, the stop or entry (the Exit at buttons, or T, L or E). */
  const exitAt = (source: "target" | "stop" | "entry") => {
    const v = shownRow[source].trim();
    if (!v) {
      setFailed(`Type the ${source} first.`);
      return;
    }
    const n = readPrice(completePrice(v, prefix));
    setRow((r) => ({ ...r, [source]: typeof n === "number" ? fmt(n) : r[source], exit: typeof n === "number" ? fmt(n) : v, exitReason: SOURCE_REASON[source] }));
    setStatus(`Exit ${REASON_LABEL[SOURCE_REASON[source]]}.`);
    setFailed(null);
  };
  const setPartial = (n: number, k: keyof PartialRow, v: string) => {
    setRow((r) => ({ ...r, partials: r.partials.map((x, i) => (i === n ? { ...x, [k]: v } : x)) }));
    setStatus(null);
    setFailed(null);
  };
  const addPartial = () => {
    if (shownRow.partials.length >= MAX_PARTIALS) return;
    const n = shownRow.partials.length;
    setRow((r) => ({ ...r, partials: [...r.partials, { pct: "50", price: "", time: "" }] }));
    setStatus(null);
    // Focus follows the new line (ux-review V1.2 P1).
    focusNext.current = `[data-partial-field="${n}-time"]`;
  };
  const removePartial = (n: number) => {
    setRow((r) => ({ ...r, partials: r.partials.filter((_, i) => i !== n) }));
    setLeftLines((l) => new Set([...l].filter((i) => i < n).concat([...l].filter((i) => i > n).map((i) => i - 1))));
    setStatus(`Partial exit ${n + 1} removed.`);
    focusNext.current = n > 0 ? `[data-partial-remove="${n - 1}"]` : "[data-add-partial]";
  };
  const setExcursion = (k: "mae" | "mfe", v: string) => {
    setRow((r) => ({ ...r, excursion: { mae: r.excursion?.mae ?? "", mfe: r.excursion?.mfe ?? "", [k]: v } }));
    setStatus(null);
    setFailed(null);
  };
  const addExcursion = () => {
    if (shownRow.excursion) return;
    setRow((r) => ({ ...r, excursion: { mae: "", mfe: "" } }));
    setStatus(null);
    focusNext.current = '[data-excursion-field="mae"]';
  };
  const removeExcursion = () => {
    setRow((r) => ({ ...r, excursion: null }));
    setLeftExcursion(false);
    setStatus("MAE and MFE removed.");
    focusNext.current = "[data-add-excursion]";
  };
  /** A pasted or dropped picture is held until the trade is saved (a screenshot needs its trade). */
  const takeShot = (files: readonly File[]) => {
    const file = files.find((f) => f.type.startsWith("image/"));
    if (!file) return false;
    const problem = attachmentFileProblem(file);
    if (problem) {
      setFailed(problem);
      setStatus(shot ? "The screenshot held before is kept." : null);
      return true;
    }
    setShot(file);
    setFailed(null);
    setStatus("Screenshot held: it is saved with the trade.");
    return true;
  };
  // A field left with something typed shows its problem; a blank one waits for Save, so leaving the
  // row (to press Undo, say) never shifts it under the pointer.
  const leave = (k: FieldKey) => {
    if (shownRow[k].trim()) setTouched((t) => new Set(t).add(k));
    if (k === "entry" || k === "stop" || k === "target" || k === "exit") {
      const v = readPrice(row[k]);
      if (typeof v === "number") setRow((r) => ({ ...r, [k]: fmt(v), ...(r.exitReason && r.exitReason !== "manual" && SOURCE_REASON[k as "entry"] === r.exitReason ? { exit: fmt(v) } : {}) }));
    }
    if (k === "open" || k === "close") {
      const t = readTime(row[k]);
      if (t) setRow((r) => ({ ...r, [k]: t }));
    }
  };
  const setSide = (dir: "long" | "short") => {
    setRow((r) => ({ ...r, direction: dir }));
    setStatus(null);
  };
  const toggleNextDay = () => {
    setRow((r) => ({ ...r, nextDay: !r.nextDay }));
    setStatus(null);
  };

  // N06: Resume fills the date, open time and pair, then focuses Entry. It never saves; a row already typed keeps its prices.
  // State follows the prop during render (React's "adjust state when a prop changes"), focus after it.
  const [resumedN, setResumedN] = useState<number | null>(null);
  if (resume && resume.n !== resumedN) {
    setResumedN(resume.n);
    setCleared(null);
    setRow((r) => ({ ...r, date: resume.date, open: resume.open }));
    if (resume.symbol && instruments.some((i) => i.symbol === resume.symbol)) setSymbol(resume.symbol);
    setStatus(null);
    setFailed(null);
  }
  useEffect(() => {
    if (resumedN !== null) refs.current.entry?.focus();
  }, [resumedN]);

  // Focus starts in the row on arrival, but not when you came by the Trades tab: focus stays on the tab (ux-reviewer, 4 Dec).
  useEffect(() => {
    const at = document.activeElement;
    if (at && at !== document.body && at.closest('nav[aria-label="Session"]')) return;
    refs.current.open?.focus();
  }, []);

  /** Save (Enter: then grade; Esc: grade later). Problems first: focus moves to the first one. */
  const submit = async (grade: boolean) => {
    setCleared(null);
    setTouched(new Set(FIELD_ORDER));
    setTried(true);
    const first = FIELD_ORDER.find((k) => problems[k]);
    if (first || !instrument) {
      setStatus(null);
      (first ? refs.current[first] : refs.current.symbol)?.focus();
      if (!instrument) setFailed("Choose the pair.");
      return;
    }
    if (!partialsOk) {
      setStatus(null);
      const bad = partial.lines.findIndex((x) => x !== null);
      setFailed(partial.lines[bad] ?? partial.total);
      // Focus moves to the problem, as for the row's own fields.
      (section.current?.querySelector(bad >= 0 ? `[data-partial-field="${bad}-${partial.fields[bad]}"]` : `[data-partial-field="0-pct"]`) as HTMLElement | null)?.focus();
      return;
    }
    if (excursionProblem) {
      setStatus(null);
      setFailed(excursionProblem);
      (section.current?.querySelector('[data-excursion-field="mae"]') as HTMLElement | null)?.focus();
      return;
    }
    // A likely typo asks once: the same prices again save as they are (ux-review V1.2 P1).
    if (typos.length && askedTypo !== typoKey) {
      setAskedTypo(typoKey);
      setFailed(null);
      // The field says which price looks off (its words float under it in focus); the status line says what Save does next.
      setStatus(`A typo? ${typos.length === 1 ? "The marked price looks off" : "The marked prices look off"}: fix it, or save again to keep it as it is.`);
      refs.current[typos[0]!.field]?.focus();
      return;
    }
    if (!persist) {
      setStatus(
        (grade
          ? "Lab: nothing is saved. In the app, Save and grade saves the trade and opens its grading, which returns here."
          : "Lab: nothing is saved. In the app, Save, grade later saves the trade and starts the next row on this date.") +
          (shot ? " The screenshot would upload onto it." : ""),
      );
      return;
    }
    if (busy || !input) return;
    if (!q?.form) {
      if (needsRate) {
        // The notice above the row already says why; take the trader to the way out.
        rateLink.current?.focus();
        setFailed(null);
      } else if (q?.problem === "partials") setFailed(`Too small to split: each partial exit and the rest need at least ${instrument && words ? words.size(Math.max(instrumentSpec(instrument).sizeStep, instrumentSpec(instrument).minSize)) : "the smallest size"}.`);
      else setFailed("This row can't be sized yet. Check its prices.");
      return;
    }
    setBusy(true);
    setFailed(null);
    rowId.current ??= crypto.randomUUID();
    if (grade) persist.setGradePending?.(true);
    const res = await persist.save(instrument.symbol, input, rowId.current).catch(() => ({
      ok: false as const, message: "Couldn't confirm the save. Check your connection and try again.",
    }));
    // Its number in replay order (guardrail 2): one more than the session's trades opened before it.
    const at = d?.openedAt?.getTime();
    // Saves made here since the page last loaded count too, so two quick saves never share a number.
    const known = [...opens, ...savedOpens.current.filter((o) => !opens.includes(o))];
    const saved = typeof at === "number" ? `Trade #${known.filter((o) => o <= at).length + 1} saved.` : "Saved.";
    if (!res.ok) {
      if (grade) persist.setGradePending?.(false);
      setBusy(false);
      setFailed(res.message);
      return;
    }
    if (typeof at === "number") savedOpens.current.push(at);
    persist.onSaved?.({ symbol: instrument.symbol, closeAt: `${closeDate}T${readTime(row.close)}` });
    const entryText = fmt(readPrice(row.entry) as number);
    setSavedPrices((m) => ({ ...m, [instrument.symbol]: entryText }));
    try {
      window.sessionStorage.setItem(persist.dateKey, row.date);
      window.sessionStorage.setItem(`${persist.dateKey}:entry:${instrument.symbol}`, entryText);
    } catch {
      // A tab that can't store the date starts the next row on the session's latest trade.
    }
    // The screenshot goes on the trade now it exists; a failed upload never undoes the save.
    // MAE and MFE that didn't save (the trade did) say so, as a screenshot that didn't upload does.
    let shotNote = res.note ? ` ${res.note}` : "";
    if (shot && persist.attach) {
      const up = await persist.attach(res.id, shot).catch(() => ({ ok: false as const, message: "Couldn't reach the server." }));
      shotNote += up.ok ? " Screenshot saved." : ` The screenshot didn't upload: ${up.message} Add it on the trade page.`;
      setShot(null);
    }
    if (grade && !persist.gradeInPlace) {
      // The row stays busy, with its id, until grading opens: a second Enter or Shift+Enter meanwhile can't
      // save a second copy.
      setStatus(`${saved}${shotNote} Opening its grading…`);
      persist.grade(res.id);
      return;
    }
    rowId.current = null;
    setBusy(false);
    setLast({ id: res.id, rev: res.rev });
    setRow(blank(row.date, row.direction));
    setTouched(new Set());
    setTried(false);
    setLeftLines(new Set());
    setLeftExcursion(false);
    setAskedTypo(null);
    setStatus(grade ? `${saved}${shotNote} Grading opened; closing it leaves the trade to grade later.` : `${saved}${shotNote} It waits in the Grade column below.`);
    // Open the drawer before refreshing the session so results-hidden masking is active before the new trade renders (H4 = A).
    if (grade) persist.grade(res.id);
    else refs.current.open?.focus();
    persist.refresh();
  };

  // Q191: Esc clears what was typed (the date, side and pair stay) and offers Restore; nothing is saved.
  const clearRow = () => {
    if (busy) return;
    const empty = blank(row.date, row.direction);
    if (JSON.stringify(row) === JSON.stringify(empty) && !shot) return;
    setCleared({ row, shot });
    rowId.current = null;
    setRow(empty);
    setShot(null);
    setTouched(new Set());
    setTried(false);
    setLeftLines(new Set());
    setAskedTypo(null);
    setFailed(null);
    setStatus("Row cleared. Nothing was saved.");
    refs.current.open?.focus();
  };
  const restoreRow = () => {
    if (!cleared) return;
    setRow(cleared.row);
    setShot(cleared.shot);
    setCleared(null);
    setStatus("Row restored.");
    refs.current.open?.focus();
  };

  const undo = async () => {
    if (!persist || !last || busy) return;
    setBusy(true);
    const res = await persist.undo(last.id, last.rev);
    setBusy(false);
    if (!res.ok) {
      setFailed(res.message);
      return;
    }
    setLast(null);
    setStatus("Undone: the trade is archived and left out of every figure.");
    persist.refresh();
    refs.current.open?.focus();
  };

  const completed = (k: FieldKey) => k !== "date" && k !== "open" && k !== "close" && !!shownRow[k].trim() && row[k] !== shownRow[k];
  // A field's problem, and any warning or likely typo on it (rebuilt from #103, Ikram 7 Dec 2026): the field's
  // label gets an ochre mark (a problem also makes the field invalid), and the words float under it only while
  // it has focus, so the row never grows. Screen readers read them as the field's description either way.
  // The words are ordinary text with an ochre mark, never ochre words (Ikram, 7 Dec 2026).
  const notes = (k: FieldKey): string[] => {
    const out: string[] = [];
    const p = shown(k);
    if (p) out.push(p);
    if (clockProblem && ((k === "open" && opened && !opened.ok) || (k === "close" && !(opened && !opened.ok) && closed && !closed.ok))) out.push(clockProblem);
    const typo = typos.find((x) => x.field === k);
    if (typo && !p) out.push(`${typo.text} A typo? Fix it, or save again to keep it.`);
    if (k === "target" && targetWarning) out.push(`${targetWarning} It still saves.`);
    if (k === "date" && outOfRange) out.push(`Outside this session's market range (${sessionRange.label}). It still saves.`);
    return out;
  };
  const mark = (k: FieldKey) => (notes(k).length ? <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 self-center text-ochre" /> : null);
  const hint = (k: FieldKey) => {
    const n = notes(k);
    // The words stay in the page for screen readers (the field's description); the box shows them in focus.
    return n.length ? (
      <>
        <span id={`${id}-${k}-problem`} className="sr-only">
          {n.join(" ")}
        </span>
        <span
          aria-hidden
          data-field-hint
          className="type-label pointer-events-none absolute top-full left-0 z-20 mt-1 hidden w-max max-w-72 flex-col gap-1 rounded-md border border-ochre/40 bg-popover px-2 py-1 text-foreground shadow-md group-focus-within:flex group-hover:flex"
        >
          {n.map((x) => (
            <span key={x} className="text-warn">
              {x}
            </span>
          ))}
        </span>
      </>
    ) : null;
  };
  const toFix = FIELD_ORDER.filter((k) => shown(k)).length;
  const describedBy = (k: FieldKey) => [completed(k) ? `${id}-${k}-reads` : null, notes(k).length ? `${id}-${k}-problem` : null].filter(Boolean).join(" ") || undefined;
  const text = (k: Exclude<FieldKey, "date">, label: string, opts: { mono?: boolean; width: string; placeholder?: string; autoFocus?: boolean }) => (
    <div className="group relative flex flex-col gap-1">
      <span className="flex items-baseline gap-1">
        <label htmlFor={`${id}-${k}`} className="type-label text-muted-foreground">
          {label}
        </label>
        {mark(k)}
        {/* A short price shows what it will read as, before it is saved (ux-review V1.2 P1). */}
        {completed(k) ? (
          <span id={`${id}-${k}-reads`} className="type-label font-mono text-foreground">
            {`→ ${row[k]}`}
          </span>
        ) : null}
      </span>
      <Input
        id={`${id}-${k}`}
        ref={(el) => {
          refs.current[k] = el;
        }}
        inputMode={opts.mono ? "decimal" : "numeric"}
        autoComplete="off"
        autoFocus={opts.autoFocus}
        placeholder={opts.placeholder}
        value={shownRow[k]}
        onChange={(e) => change(k, e.target.value)}
        onBlur={() => leave(k)}
        aria-invalid={shown(k) ? true : undefined}
        aria-describedby={describedBy(k)}
        data-row-open={k === "open" ? true : undefined}
        className={cn("h-9", opts.width, opts.mono && "font-mono")}
      />
      {hint(k)}
    </div>
  );

  const [keysOpen, setKeysOpen] = useState(false);

  useEffect(() => {
    const onWindowKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key !== "?") return;
      if (isTypingTarget(e.target)) return;
      e.preventDefault();
      setKeysOpen((open) => !open);
    };
    window.addEventListener("keydown", onWindowKey);
    return () => window.removeEventListener("keydown", onWindowKey);
  }, []);

  return (
    // Plain letters are this row's (B, S, N): the shell's shortcuts pause on the page, so a slipped focus never leaves a half-typed trade.
    <section
      ref={section}
      data-local-keys
      aria-labelledby={`${id}-title`}
      className="card-surface @container/ticket flex flex-col gap-4 p-5"
      onPaste={(e) => {
        if (takeShot([...e.clipboardData.files])) e.preventDefault();
      }}
      onDragOver={(e) => {
        if ([...e.dataTransfer.items].some((x) => x.kind === "file")) e.preventDefault();
      }}
      onDrop={(e) => {
        if (takeShot([...e.dataTransfer.files])) e.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="type-card-title">
          Next trade{instrument ? ` · ${instrument.label}` : ""}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Keyboard shortcuts"
          aria-keyshortcuts="?"
          title="Keyboard shortcuts"
          onClick={() => setKeysOpen(true)}
        >
          <HelpCircle aria-hidden strokeWidth={1.5} className="size-4" />
        </Button>
      </div>
      <ShortcutSheet open={keysOpen} onOpenChange={setKeysOpen} title="Backtest entry shortcuts" items={BACKTEST_KEYS} />
      {zoneHref ? (
        <p className="type-label -mt-2 text-muted-foreground">
          {`Times as your chart shows them, in ${zoneName(zone)}${chartZone ? "" : " (your own zone)"}. `}
          <Link href={zoneHref as Route} className="font-medium text-foreground underline underline-offset-2">
            Change the chart&apos;s time zone
          </Link>
        </p>
      ) : null}
      {needsRate && instrument ? (
        <p className="type-label flex flex-wrap items-baseline gap-x-2 text-warn">
          {noRateText(instrument, accountCurrency)}
          {editHref ? (
            <Link ref={rateLink} href={editHref as Route} className="font-medium text-foreground underline underline-offset-2">
              {`Add a ${valueCurrency} rate`}
            </Link>
          ) : null}
        </p>
      ) : null}
      {/* A wide ticket (one pane, under 1680px) keeps its preview in a column beside the fields, so the card fills its width (Ikram, 8 Dec 2026). */}
      <div className="grid gap-4 @[1000px]/ticket:grid-cols-[minmax(0,1fr)_24rem] @[1000px]/ticket:items-start">
      <div className="flex min-w-0 flex-col gap-4">
      <form
        className="flex flex-wrap items-end gap-3"
        aria-busy={busy || undefined}
        onKeyDown={(e) => {
          // Keys inside the Pair list (its typeahead, Esc to close it) belong to the list.
          const t = e.target as HTMLElement;
          if (t.closest('[role="listbox"],[role="combobox"]') || refs.current.symbol?.getAttribute("aria-expanded") === "true") return;
          const key = e.key.toLowerCase();
          if ((key === "b" || key === "s" || key === "n" || key === "d") && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            if (key === "n") toggleNextDay();
            else if (key === "d") {
              if (DATE.test(row.date)) change("date", nextMarketDay(row.date));
            } else setSide(key === "b" ? "long" : "short");
          }
          // Other letters never land in a partial line's numbers ("t1.08750").
          if (t.closest("[data-partial],[data-excursion]") && /^[a-z]$/.test(key) && !e.ctrlKey && !e.metaKey && !e.altKey) e.preventDefault();
          // Esc on a partial line drops that line; it never saves the trade (ux-review V1.2 P1).
          const line = t.closest<HTMLElement>("[data-partial]");
          if (e.key === "Escape" && line) {
            e.preventDefault();
            removePartial(Number(line.dataset.partial));
            return;
          }
          if (e.key === "Escape" && t.closest("[data-excursion]")) {
            e.preventDefault();
            removeExcursion();
            return;
          }
          // A partial line's keys are its own fields (no exit keys there).
          if ((key === "t" || key === "l" || key === "e") && !e.ctrlKey && !e.metaKey && !e.altKey && !t.closest("[data-partial],[data-excursion]")) {
            e.preventDefault();
            exitAt(EXIT_KEYS[key]);
          }
          // Shift+Enter saves to grade later; Esc clears the row (Q191).
          if (e.key === "Enter" && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            void submit(false);
            return;
          }
          if (e.key === "Escape" && !e.defaultPrevented) {
            e.preventDefault();
            clearRow();
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(true);
        }}
      >
        {defaultSymbol && symbol === defaultSymbol && !preferred ? null : (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-symbol`} className="type-label text-muted-foreground">
              Pair
            </label>
            <Select items={instruments.map((i) => ({ value: i.symbol, label: i.label }))} value={symbol ?? undefined} onValueChange={(x) => setSymbol(typeof x === "string" ? x : null)}>
              <SelectTrigger
                id={`${id}-symbol`}
                ref={(el) => {
                  refs.current.symbol = el;
                }}
                className="h-9 w-32"
              >
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                {instruments.map((i) => (
                  <SelectItem key={i.symbol} value={i.symbol}>
                    {i.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="group relative flex flex-col gap-1">
          <span className="flex items-baseline gap-1">
            <label htmlFor={`${id}-date`} className="type-label text-muted-foreground">
              Market date
            </label>
            {mark("date")}
          </span>
          <Input
            id={`${id}-date`}
            ref={(el) => {
              refs.current.date = el;
            }}
            type="date"
            value={row.date}
            onChange={(e) => change("date", e.target.value)}
            onBlur={() => leave("date")}
            aria-invalid={shown("date") ? true : undefined}
            aria-describedby={describedBy("date")}
            className="h-9 w-40"
          />
          {hint("date")}
        </div>
        {/* F14: one step to the next market day, weekends skipped; the date stays as picked otherwise. */}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 self-end px-2.5 tabular-nums in-data-[design=premium]:max-sm:h-11 in-data-[design=premium]:pointer-coarse:h-11"
          disabled={!/^\d{4}-\d{2}-\d{2}$/.test(row.date)}
          onClick={() => change("date", nextMarketDay(row.date))}
          aria-label="+1d: next market day"
          aria-keyshortcuts="D"
          title="Next market day (weekends skipped)"
        >
          +1d
        </Button>
        {text("open", `Open (${zoneName(zone)}${chartZone ? ", chart" : ""})`, { width: "w-36", placeholder: "HH:MM" })}
        {text("close", "Close", { width: "w-24", placeholder: "HH:MM" })}
        <button
          type="button"
          aria-pressed={row.nextDay}
          aria-keyshortcuts="N"
          onClick={toggleNextDay}
          onKeyDown={(e) => {
            // Enter saves, as everywhere in the row; Space toggles.
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          className={cn(
            "type-label inline-flex h-9 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring in-data-[design=premium]:max-sm:h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
            row.nextDay ? "bg-raised font-medium text-foreground ring-1 ring-input" : "text-muted-foreground ring-1 ring-input hover:text-foreground",
          )}
        >
          Next day
        </button>
        <div role="radiogroup" aria-label="Side" className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground" aria-hidden>
            Side
          </span>
          <div className="flex gap-1">
            {(["long", "short"] as const).map((dir) => {
              const on = row.direction === dir;
              return (
                <button
                  key={dir}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-keyshortcuts={dir === "long" ? "B" : "S"}
                  // Standard WAI-ARIA roving tabIndex so keyboard-only users can Tab to Side and switch with arrows (P1-1 / D4).
                  tabIndex={on ? 0 : -1}
                  onClick={() => setSide(dir)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
                      e.preventDefault();
                      const next = dir === "long" ? "short" : "long";
                      setSide(next);
                      (e.currentTarget.parentElement?.querySelector(`[data-dir="${next}"]`) as HTMLElement | null)?.focus();
                    }
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.form?.requestSubmit();
                    }
                  }}
                  data-dir={dir}
                  className={cn(
                    "type-label inline-flex h-9 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring in-data-[design=premium]:max-sm:h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
                    on ? "bg-raised font-medium text-foreground ring-1 ring-input" : "text-muted-foreground ring-1 ring-input hover:text-foreground",
                  )}
                >
                  {dir === "long" ? "Long" : "Short"}
                </button>
              );
            })}
          </div>
        </div>
        {/* Two lines, read like a ticket: when and which way, then the prices and how it closed (V1.2 P2-b), so Exit never wraps away from Entry, Stop and Target. */}
        <div aria-hidden className="basis-full" />
        {text("entry", "Entry", { mono: true, width: "w-28", placeholder: prefix ?? undefined })}
        {text("stop", "Stop", { mono: true, width: "w-28" })}
        {text("target", "Target (optional)", { mono: true, width: "w-28" })}
        {text("exit", `${shownRow.partials.length ? "Last exit" : "Exit"}${row.exitReason && row.exitReason !== "manual" ? ` · ${REASON_LABEL[row.exitReason]}` : ""}`, { mono: true, width: "w-28" })}
        {/* One click fills the exit at the target, the stop or the entry, and records why it closed (V1.2 P1; the T / L / E keys do the same). */}
        {/* Audit P2-7: hidden, not disabled, until there is an entry; each button shows in its place once its price is typed. */}
        {shownRow.entry.trim() ? (
        <div role="group" aria-label="Exit at" className="flex flex-col gap-1">
          <span className="type-label text-muted-foreground" aria-hidden>
            Exit at
          </span>
          <div className="flex gap-1">
            {(["target", "stop", "entry"] as const).map((src) => {
              const on = row.exitReason === SOURCE_REASON[src];
              return (
                <button
                  key={src}
                  type="button"
                  aria-pressed={on}
                  aria-keyshortcuts={src === "target" ? "T" : src === "stop" ? "L" : "E"}
                  tabIndex={!shownRow[src].trim() ? -1 : undefined}
                  onClick={() => exitAt(src)}
                  className={cn(
                    "type-label inline-flex h-9 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring in-data-[design=premium]:max-sm:h-11 in-data-[design=premium]:max-sm:min-w-11 in-data-[design=premium]:pointer-coarse:h-11 in-data-[design=premium]:pointer-coarse:min-w-11",
                    // One fixed order: a button with no price yet keeps its place, unseen, so the others never move under the pointer (ux-reviewer).
                    !shownRow[src].trim() && "invisible",
                    on ? "bg-raised font-medium text-foreground ring-1 ring-input" : "text-muted-foreground ring-1 ring-input hover:text-foreground",
                  )}
                >
                  {src === "target" ? "Target" : src === "stop" ? "Stop" : "Entry"}
                </button>
              );
            })}
          </div>
        </div>
        ) : null}
        {shownRow.partials.length ? (
          <ul aria-label="Partial exits" className="flex w-full flex-col gap-2">
            {shownRow.partials.map((x, n) => {
              const bad = (tried || leftLines.has(n)) && partial.lines[n] ? `${id}-partial-${n}` : undefined;
              return (
              <li
                key={n}
                data-partial={n}
                className="flex flex-wrap items-end gap-3 border-l-2 border-border pl-3"
                onBlur={(e) => {
                  // A line is checked once focus leaves it, as each field of the row is.
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLeftLines((l) => new Set(l).add(n));
                }}
              >
                <span className="type-label pb-2 text-muted-foreground">{`Partial exit ${n + 1}`}</span>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-muted-foreground">Time</span>
                  <Input
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="HH:MM"
                    data-partial-field={`${n}-time`}
                    value={x.time}
                    onChange={(e) => setPartial(n, "time", e.target.value)}
                    onBlur={() => {
                      const t = readTime(x.time);
                      if (t) setPartial(n, "time", t);
                    }}
                    className="h-9 w-24"
                    aria-invalid={bad ? true : undefined}
                    aria-describedby={bad}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-muted-foreground">% of size</span>
                  <Input inputMode="decimal" autoComplete="off" data-partial-field={`${n}-pct`} value={x.pct} onChange={(e) => setPartial(n, "pct", e.target.value)} className="h-9 w-20" aria-invalid={bad ? true : undefined} aria-describedby={bad} />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="type-label text-muted-foreground">Price</span>
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    data-partial-field={`${n}-price`}
                    value={x.price}
                    onChange={(e) => setPartial(n, "price", e.target.value)}
                    onBlur={() => {
                      const v = readPrice(completePrice(x.price, prefix));
                      if (typeof v === "number") setPartial(n, "price", fmt(v));
                    }}
                    className="h-9 w-28 font-mono"
                    aria-invalid={bad ? true : undefined}
                    aria-describedby={bad}
                  />
                </label>
                <Button type="button" variant="ghost" size="icon" data-partial-remove={n} onClick={() => removePartial(n)} aria-label={`Remove partial exit ${n + 1}`}>
                  <X aria-hidden strokeWidth={1.5} />
                </Button>
                {bad ? (
                  <p id={bad} className="type-label w-full text-warn">
                    {partial.lines[n]}
                  </p>
                ) : null}
              </li>
              );
            })}
            {restPct > 0 && restPct < 100 ? (
              <li className="type-label border-l-2 border-border pl-3 text-muted-foreground">{`The rest (${restPct.toLocaleString("en-GB", { maximumFractionDigits: 2 })}%) closes at the exit.`}</li>
            ) : null}
          </ul>
        ) : null}
        {shownRow.excursion ? (
          <div
            role="group"
            aria-label="MAE and MFE"
            data-excursion
            className="flex w-full flex-wrap items-end gap-3 border-l-2 border-border pl-3"
            onBlur={(e) => {
              // Checked once focus leaves the line, as a partial line is.
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setLeftExcursion(true);
            }}
          >
            <span className="type-label pb-2 text-muted-foreground">Reached while open</span>
            {(["mae", "mfe"] as const).map((k) => {
              const bad = (tried || leftExcursion) && excursionProblem ? `${id}-excursion` : undefined;
              return (
                <label key={k} className="flex flex-col gap-1">
                  <span className="type-label text-muted-foreground">{k === "mae" ? "MAE (worst price)" : "MFE (best price)"}</span>
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    data-excursion-field={k}
                    value={shownRow.excursion![k]}
                    onChange={(e) => setExcursion(k, e.target.value)}
                    onBlur={() => {
                      const v = readPrice(completePrice(shownRow.excursion?.[k] ?? "", prefix));
                      if (typeof v === "number") setExcursion(k, fmt(v));
                    }}
                    className="h-9 w-28 font-mono"
                    aria-invalid={bad ? true : undefined}
                    aria-describedby={bad}
                  />
                </label>
              );
            })}
            <Button type="button" variant="ghost" size="icon" onClick={removeExcursion} aria-label="Remove MAE and MFE">
              <X aria-hidden strokeWidth={1.5} />
            </Button>
            {(tried || leftExcursion) && excursionProblem ? (
              <p id={`${id}-excursion`} className="type-label w-full text-warn">
                {excursionProblem}
              </p>
            ) : null}
          </div>
        ) : null}
        {/* The trade's actions, Save last: after its partial exits, not before them (ui-review V1.2 P1). */}
        <div className="flex w-full flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-add-partial
          onClick={addPartial}
          onKeyDown={(e) => {
            // Enter saves, as everywhere in the row; Space adds a line.
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          disabled={shownRow.partials.length >= MAX_PARTIALS}
        >
          <Plus aria-hidden strokeWidth={1.5} /> Partial exit
        </Button>
        {/* Audit P0-7: the prices the replay reached, so the Stats tab reads how far trades ran. Hidden once its line is open. */}
        {shownRow.excursion ? null : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-add-excursion
          onClick={addExcursion}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        >
          <Plus aria-hidden strokeWidth={1.5} /> MAE / MFE
        </Button>
        )}
        {onAddInstrument ? (
          <Button type="button" variant="ghost" size="sm" onClick={onAddInstrument}>
            <Plus aria-hidden strokeWidth={1.5} /> Add instrument
          </Button>
        ) : null}
        {partial.total ? <p className="type-label text-warn">{partial.total}</p> : null}
        {shot ? (
          <p className="type-label inline-flex items-center gap-2 text-muted-foreground">
            <ImageIcon aria-hidden strokeWidth={1.5} className="size-4" />
            1 screenshot, saved with the trade
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShot(null);
                setFailed(null);
                setStatus("Screenshot removed.");
                focusNext.current = 'button[type="submit"]';
              }}
            >
              Remove
            </Button>
          </p>
        ) : (
          <p className="type-label text-muted-foreground">Paste or drop a screenshot here to save it with the trade.</p>
        )}
        {/* Two ways out, both visible (Enter and Shift+Enter do the same): grade it now, or keep logging and grade later. */}
        {/* The two saves stay together, at the right, when the row narrows (two panes from 1680px). */}
        <div className="ml-auto flex items-center gap-3">
          {/* How many fields still stop Save, beside it; each field says what it needs while in focus. */}
          {/* A button: it takes you to the first field that needs you, where its words show. */}
          <span role="status" className="contents">
            {toFix ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="type-label text-warn"
                onClick={() => refs.current[FIELD_ORDER.find((k) => shown(k))!]?.focus()}
              >
                {`${toFix} to fix`}
              </Button>
            ) : null}
          </span>
          <Button type="button" variant="outline" disabled={busy} aria-keyshortcuts="Shift+Enter" onClick={() => void submit(false)}>
            Save, grade later
          </Button>
          <Button type="submit" disabled={busy} aria-keyshortcuts="Enter">
            {busy ? "Saving…" : "Save and grade"}
          </Button>
        </div>
        </div>
      </form>

      </div>
      {/* V1.1 P1-9: the preview is one quiet line under the row (a column beside it on a wide ticket), not a card of dashes. */}
      <div role="group" aria-label="Preview" className="flex flex-col gap-1 border-t border-border pt-3 @[1000px]/ticket:border-t-0 @[1000px]/ticket:border-l @[1000px]/ticket:pl-6 @[1000px]/ticket:pt-0">
        {/* Audit P2-7: no row of dashes. A figure shows once it has a number; with none yet, one line says what fills it. */}
        {!d && !sizing ? <p className="type-label text-muted-foreground">Type the times, entry, stop and exit to see R, size, risk and costs.</p> : null}
        <dl className="flex flex-wrap items-start gap-x-8 gap-y-2 empty:hidden @[1000px]/ticket:grid @[1000px]/ticket:grid-cols-2 @[1000px]/ticket:gap-x-6 @[1000px]/ticket:gap-y-3">
          {d?.r ? <Fig label="R after costs">{persist?.maskResults ? "Hidden" : <RValue value={d.r} />}</Fig> : null}
          {!persist?.maskResults && shownRow.partials.length && d?.exit != null ? (
            <Fig label="Average exit">
              <span className="font-mono">{d.exit.toFixed(decimals)}</span>
              <span className="type-label block font-normal text-muted-foreground">{`${shownRow.partials.length + 1} exits`}</span>
            </Fig>
          ) : null}
          {sizing ? (
          <>
          <Fig label={instrument ? sizeLabels(instrument).Units : "Size"}>
            <span className="font-mono">{words ? (privacy ? MASK : words.sizeNumber(sizing.lots)) : "—"}</span>
            {instrument ? <span className="type-label block font-normal text-muted-foreground">{privacy ? null : sizingKindText(sizing.kind, instrument, sizing.lots, moneySymbol)}</span> : null}
          </Fig>
          <Fig label="Risk" tip={sizing && (sizing.aboveSessionRisk || overCap) ? riskNote(sizing) : undefined}>
            {sizing && (sizing.aboveSessionRisk || overCap) ? (
              // Above the session's risk or your cap: marked here, the words in the (i) tip (Ikram, 7 Dec 2026).
              <span className="inline-flex items-center gap-1 text-warn">
                <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3.5" />
                {`${sizing.riskPct.toFixed(2)}%`}
                <span className="type-label font-normal">{overCap ? "above your cap" : "above the session's"}</span>
              </span>
            ) : sizing ? (
              `${sizing.riskPct.toFixed(2)}%`
            ) : (
              "—"
            )}
            {sizing ? <span className="type-label block font-normal text-muted-foreground">of {money(sizing.balanceUsed)}</span> : null}
          </Fig>
          <Fig label="Costs" tip="Commission and fees, in the account's currency: the session's cost per unit when it sets one, else the instrument's own costs.">
            {sizing ? money(sizing.commission + sizing.fee) : "—"}
            {sizing ? <span className="type-label block font-normal text-muted-foreground">{sizing.costSource === "session" ? "the session's cost per unit" : "the instrument's own costs"}</span> : null}
          </Fig>
          </>
          ) : null}
          {d ? <Fig label="Session · window" tip={`Session and window come from the open time, in your own zone (${zoneName(settings.timeZone)}).`}>{`${d.session ? d.session.replace(/^\w/, (c) => c.toUpperCase()) : "Outside every session"} · ${d.window ?? "no window"}`}</Fig> : null}
        </dl>
        {row.nextDay ? <p className="type-label text-muted-foreground">{`Closes on ${dayLabel(closeDate)}.`}</p> : null}
      </div>
      </div>
      {failed ? (
        <p className="type-label text-warn" role="alert">
          {failed}
        </p>
      ) : null}
      <div className="flex min-h-6 flex-wrap items-center gap-3">
        <p className="type-label text-muted-foreground" role="status">
          {status ?? ""}
        </p>
        {last && persist ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void undo()} disabled={busy}>
            Undo
          </Button>
        ) : null}
        {cleared ? (
          <Button type="button" variant="outline" size="sm" onClick={restoreRow} disabled={busy}>
            Restore
          </Button>
        ) : null}
      </div>
    </section>
  );
}
