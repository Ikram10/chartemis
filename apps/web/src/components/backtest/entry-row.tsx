"use client";

import { deriveEntry, instrumentSpec, PIP_VALUE_DEFAULT_CURRENCY, instrumentWords, isOverRiskCap, parseWallTime, quickEntryForm, type CurrencyRates, type Instrument, type QuickEntryRow, type TradingSettings } from "@chartemis/core";
import { noRateText, sizingKindText } from "@/lib/backtest/quick-words";
import { ChevronRight } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { RValue } from "@/components/r-value";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { MASK, useViewMode } from "@/lib/view-mode";
import { sizeLabels } from "@/components/trade/size-labels";
import { Fig } from "./backtest-lab";

/**
 * The quick-entry row (Phase 6A lab, live in 6B-ii): keyboard first for bar replay. Focus starts in
 * the row; the market date carries on from the last trade; open and close are HH:MM in your zone, and N
 * puts the close on the next day; B and S set the side. Each problem shows on its own field once a typed
 * value is left or Save is pressed, and Save moves focus there.
 *
 * With `persist` (the app): Enter saves the trade and opens its grading, which returns to the session;
 * Esc saves it to grade later and starts a fresh row on the same date, with Undo. Without it (the lab)
 * nothing is saved and the row says what would happen.
 */

export type QuickSaveResult = { readonly ok: true; readonly id: string; readonly rev: number } | { readonly ok: false; readonly message: string };

export interface EntryRowPersist {
  readonly save: (symbol: string, row: QuickEntryRow, id: string) => Promise<QuickSaveResult>;
  readonly undo: (id: string, rev: number) => Promise<QuickSaveResult>;
  /** Saved with Enter: open its grading. */
  readonly grade: (id: string) => void;
  /** Saved with Esc, or undone: the session's list and strip read again. */
  readonly refresh: () => void;
  /** Where the market date is kept between rows in this tab (per session). */
  readonly dateKey: string;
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
}


type FieldKey = "date" | "open" | "close" | "entry" | "stop" | "target" | "exit";
const FIELD_ORDER: readonly FieldKey[] = ["date", "open", "close", "entry", "stop", "target", "exit"];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A price as typed: a comma reads as a decimal point; anything else that isn't a number is "bad". */
const readPrice = (s: string): number | null | "bad" => {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const v = Number(t);
  return Number.isFinite(v) && v > 0 ? v : "bad";
};
/** A price to the instrument's decimals (one more than its pip), as a platform shows it. */
const decimalsOf = (pipSize: number) => Math.min(8, Math.max(0, Math.round(-Math.log10(pipSize)) + 1));
const HHMM = /^([01]?\d|2[0-3]):?([0-5]\d)$/;
/** "0820", "8:20" or "08:20" → "08:20"; null when it doesn't read as a time. */
const readTime = (s: string): string | null => {
  const m = HHMM.exec(s.trim());
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
};
/** The day after a "YYYY-MM-DD" date. */
const nextDate = (d: string): string => {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10);
};

/** The next Monday–Friday after a "YYYY-MM-DD" date (V1.1 P1-9, F14): replay goes day by day. */
const nextMarketDay = (d: string): string => {
  let next = nextDate(d);
  for (let i = 0; i < 3; i++) {
    const wd = new Date(`${next}T00:00:00Z`).getUTCDay();
    if (wd !== 0 && wd !== 6) break;
    next = nextDate(next);
  }
  return next;
};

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
}

/** One problem per field, in the row's words; the first one in the row is the one Save moves to. */
function rowProblems(row: RowState): Partial<Record<FieldKey, string>> {
  const p: Partial<Record<FieldKey, string>> = {};
  if (!DATE.test(row.date)) p.date = "Pick the market date.";
  const open = readTime(row.open);
  const close = readTime(row.close);
  if (!open) p.open = "Type the open as HH:MM, e.g. 08:20.";
  if (!close) p.close = "Type the close as HH:MM, e.g. 10:05.";
  else if (open && !row.nextDay && close < open) p.close = "The close is before the open. Held past midnight? Press N for a next-day close.";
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
  if (exit === null) p.exit = "Type the exit price.";
  else if (exit === "bad") p.exit = bad;
  return p;
}

/** Warnings that never block Save: a target on the loss side, a price far from entry (a likely typo). */
function rowWarnings(row: RowState): string[] {
  const entry = readPrice(row.entry);
  if (typeof entry !== "number") return [];
  const w: string[] = [];
  const target = readPrice(row.target);
  if (typeof target === "number" && (row.direction === "long" ? target <= entry : target >= entry)) w.push("The target sits on the loss side of entry, so planned R is left out.");
  const far = (["stop", "target", "exit"] as const).filter((k) => {
    const v = readPrice(row[k]);
    return typeof v === "number" && Math.abs(v - entry) / entry > 0.05;
  });
  if (far.length) w.push(`${far.map((k) => k[0]!.toUpperCase() + k.slice(1)).join(" and ")} ${far.length === 1 ? "is" : "are"} more than 5% from entry. A typo?`);
  return w;
}

/** "2026-03-25" → "Wed 25 Mar", as the session's trade list writes dates. */
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const noSubscribe = () => () => {};
const storedDate = (key: string | undefined): string | null => {
  if (!key || typeof window === "undefined") return null;
  try {
    const v = window.sessionStorage.getItem(key);
    return v && DATE.test(v) ? v : null;
  } catch {
    return null;
  }
};

export function EntryRow({ startDate, start, sizing: session, balanceAt, riskCapPct, instruments, defaultSymbol, settings, accountCurrency, moneySymbol, sessionRange, persist, editHref }: EntryRowProps) {
  // Privacy hides money and size here too, as on Add trade (Q49).
  const privacy = useViewMode((m) => m.mode) === "privacy";
  const [symbol, setSymbol] = useState<string | null>(defaultSymbol ?? (instruments.length === 1 ? instruments[0]!.symbol : null));
  const instrument = instruments.find((i) => i.symbol === symbol) ?? null;
  // V1.2 P0-4: an instrument valued in another currency with no session rate can't be sized or costed.
  // Said before a row is typed, not after (ux-review V1.2 PR 2).
  const valueCurrency = (instrument?.pipValue.currency ?? PIP_VALUE_DEFAULT_CURRENCY).toUpperCase();
  const needsRate = !!instrument && valueCurrency !== accountCurrency.toUpperCase() && !(session.rates && Object.hasOwn(session.rates, valueCurrency));
  const rateLink = useRef<HTMLAnchorElement>(null);
  const decimals = decimalsOf(instrument?.pipSize ?? 0.0001);
  const fmt = (v: number | null | undefined) => (v === null || v === undefined ? "" : v.toFixed(decimals));
  const blank = (date: string, direction: "long" | "short"): RowState => ({ date, open: "", close: "", nextDay: false, direction, entry: "", stop: "", target: "", exit: "" });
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
        }
      : blank("", "long"),
  );
  const [touched, setTouched] = useState<ReadonlySet<FieldKey>>(new Set());
  const [status, setStatus] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [last, setLast] = useState<{ id: string; rev: number } | null>(null);
  const [busy, setBusy] = useState(false);
  // The row's trade id, made on its first Save so a retried save stays one trade (save_trade is idempotent on it).
  const rowId = useRef<string | null>(null);
  const id = useId();
  const refs = useRef<Partial<Record<FieldKey | "symbol", HTMLElement | null>>>({});
  const zone = settings.timeZone;

  // The market date carries on from the last row saved in this tab (none on the server, so no
  // hydration mismatch); a date picked in the row wins.
  const stored = useSyncExternalStore(noSubscribe, () => storedDate(persist?.dateKey), () => null);
  const row: RowState = { ...typed, date: typed.date || stored || startDate };

  const problems = rowProblems(row);
  const shown = (k: FieldKey) => (touched.has(k) ? problems[k] : undefined);
  const ok = Object.keys(problems).length === 0 && instrument !== null;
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
      }
    : null;
  const opened = input ? parseWallTime(input.openTime, zone) : null;
  const balance = opened?.ok ? balanceAt(opened.at.getTime()) : null;
  const q = input && instrument ? quickEntryForm(input, session, { instrument, accountCurrency, balance }) : null;
  const d = q?.form ? deriveEntry(q.form, { accountCurrency, settings, rates: session.rates }) : null;
  const words = instrument ? instrumentWords(instrument) : null;
  const sizing = q?.sizing ?? null;
  // As grading decides it (Q120: exactly on the cap is within it).
  const overCap = sizing ? isOverRiskCap(sizing.riskPct, riskCapPct) : false;
  // A time that doesn't exist in your zone (the spring-forward hour) can't be saved.
  const closed = input ? parseWallTime(input.closeTime, zone) : null;
  const clockProblem = (opened && !opened.ok) || (closed && !closed.ok) ? `${opened && !opened.ok ? "The open" : "The close"} falls in the hour skipped by a clock change in ${zone}. Pick another minute.` : null;
  const outOfRange = DATE.test(row.date) && (row.date < sessionRange.from || row.date > sessionRange.to);
  const warnings = [...rowWarnings(row), ...(outOfRange ? [`Outside this session's market range (${sessionRange.label}).`] : [])];
  const money = (v: number) => (privacy ? MASK : `${moneySymbol}${v.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

  // Q185: above the session's risk % (even at 0.01 lot) still saves; only above your cap is it a Rule break.
  const riskNote = (z: NonNullable<typeof sizing>) => {
    const pct = `${z.riskPct.toFixed(2)}%`;
    const least = instrument && words ? words.size(instrumentSpec(instrument).minSize) : "the smallest size";
    const first = z.aboveSessionRisk ? `Even ${least} risks ${pct}, above the session's ${session.riskPct}%.` : `This size risks ${pct}.`;
    return overCap ? `${first} That is above your ${riskCapPct}% cap, so it saves and its grade will read Rule break.` : `${first} It still saves.`;
  };

  const change = (k: keyof RowState, v: string) => {
    setRow((r) => ({ ...r, [k]: v }));
    setStatus(null);
    setFailed(null);
  };
  // A field left with something typed shows its problem; a blank one waits for Save, so leaving the
  // row (to press Undo, say) never shifts it under the pointer.
  const leave = (k: FieldKey) => {
    if (row[k].trim()) setTouched((t) => new Set(t).add(k));
    if (k === "entry" || k === "stop" || k === "target" || k === "exit") {
      const v = readPrice(row[k]);
      if (typeof v === "number") setRow((r) => ({ ...r, [k]: fmt(v) }));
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

  // Focus starts in the row on arrival, but not when you came by the Trades tab: focus stays on the tab (ux-reviewer, 4 Dec).
  useEffect(() => {
    const at = document.activeElement;
    if (at && at !== document.body && at.closest('nav[aria-label="Session"]')) return;
    refs.current.open?.focus();
  }, []);

  /** Save (Enter: then grade; Esc: grade later). Problems first: focus moves to the first one. */
  const submit = async (grade: boolean) => {
    setTouched(new Set(FIELD_ORDER));
    const first = FIELD_ORDER.find((k) => problems[k]);
    if (first || !instrument) {
      setStatus(null);
      (first ? refs.current[first] : refs.current.symbol)?.focus();
      if (!instrument) setFailed("Choose the pair.");
      return;
    }
    if (!persist) {
      setStatus(
        grade
          ? "Lab: nothing is saved. In the app, Enter saves the trade and opens its grading, which returns here."
          : "Lab: nothing is saved. In the app, Esc saves the trade to grade later and starts the next row on this date.",
      );
      return;
    }
    if (busy || !input) return;
    if (!q?.form) {
      if (needsRate) {
        // The notice above the row already says why; take the trader to the way out.
        rateLink.current?.focus();
        setFailed(null);
      } else setFailed("This row can't be sized yet. Check its prices.");
      return;
    }
    setBusy(true);
    setFailed(null);
    rowId.current ??= crypto.randomUUID();
    const res = await persist.save(instrument.symbol, input, rowId.current);
    if (!res.ok) {
      setBusy(false);
      setFailed(res.message);
      return;
    }
    try {
      window.sessionStorage.setItem(persist.dateKey, row.date);
    } catch {
      // A tab that can't store the date starts the next row on the session's latest trade.
    }
    if (grade) {
      // The row stays busy, with its id, until grading opens: a second Enter or Esc meanwhile can't
      // save a second copy.
      setStatus("Saved. Opening its grading…");
      persist.grade(res.id);
      return;
    }
    rowId.current = null;
    setBusy(false);
    setLast({ id: res.id, rev: res.rev });
    setRow(blank(row.date, row.direction));
    setTouched(new Set());
    setStatus("Saved. It waits in the Grade column below.");
    persist.refresh();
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

  const describedBy = (k: FieldKey) => (shown(k) ? `${id}-${k}-problem` : undefined);
  const text = (k: Exclude<FieldKey, "date">, label: string, opts: { mono?: boolean; width: string; placeholder?: string; autoFocus?: boolean }) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${k}`} className="type-label text-muted-foreground">
        {label}
      </label>
      <Input
        id={`${id}-${k}`}
        ref={(el) => {
          refs.current[k] = el;
        }}
        inputMode={opts.mono ? "decimal" : "numeric"}
        autoComplete="off"
        autoFocus={opts.autoFocus}
        placeholder={opts.placeholder}
        value={row[k]}
        onChange={(e) => change(k, e.target.value)}
        onBlur={() => leave(k)}
        aria-invalid={shown(k) ? true : undefined}
        aria-describedby={describedBy(k)}
        className={cn("h-9", opts.width, opts.mono && "font-mono")}
      />
    </div>
  );

  return (
    // Plain letters are this row's (B, S, N): the shell's shortcuts pause on the page, so a slipped focus never leaves a half-typed trade.
    <section data-local-keys aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-title`} className="type-card-title">
          Next trade{instrument ? ` · ${instrument.label}` : ""}
        </h2>
        <p className="type-label text-muted-foreground">
          <kbd className="font-mono">B</kbd> / <kbd className="font-mono">S</kbd> long or short · <kbd className="font-mono">N</kbd> close next day · <kbd className="font-mono">Enter</kbd> saves and grades ·{" "}
          <kbd className="font-mono">Esc</kbd> saves to grade later
        </p>
      </div>
      {needsRate && instrument ? (
        <p className="type-label flex flex-wrap items-baseline gap-x-2 text-ochre">
          {noRateText(instrument, accountCurrency)}
          {editHref ? (
            <Link ref={rateLink} href={editHref as Route} className="font-medium text-foreground underline underline-offset-2">
              {`Add a ${valueCurrency} rate`}
            </Link>
          ) : null}
        </p>
      ) : null}
      <form
        className="flex flex-wrap items-end gap-3"
        aria-busy={busy || undefined}
        onKeyDown={(e) => {
          // Keys inside the Pair list (its typeahead, Esc to close it) belong to the list.
          const t = e.target as HTMLElement;
          if (t.closest('[role="listbox"],[role="combobox"]') || refs.current.symbol?.getAttribute("aria-expanded") === "true") return;
          const key = e.key.toLowerCase();
          if ((key === "b" || key === "s" || key === "n") && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            if (key === "n") toggleNextDay();
            else setSide(key === "b" ? "long" : "short");
          }
          if (e.key === "Escape" && !e.defaultPrevented) {
            e.preventDefault();
            void submit(false);
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          void submit(true);
        }}
      >
        {defaultSymbol ? null : (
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
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-date`} className="type-label text-muted-foreground">
            Market date
          </label>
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
        </div>
        {/* F14: one step to the next market day, weekends skipped; the date stays as picked otherwise. */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-ml-2 self-end"
          disabled={!/^\d{4}-\d{2}-\d{2}$/.test(row.date)}
          onClick={() => change("date", nextMarketDay(row.date))}
          aria-label="Next market day"
          title="Next market day (weekends skipped)"
        >
          <ChevronRight aria-hidden strokeWidth={1.5} />
        </Button>
        {text("open", `Open (${zone})`, { width: "w-36", placeholder: "HH:MM" })}
        {text("close", "Close", { width: "w-24", placeholder: "HH:MM" })}
        <button
          type="button"
          aria-pressed={row.nextDay}
          onClick={toggleNextDay}
          onKeyDown={(e) => {
            // Enter saves, as everywhere in the row; Space toggles.
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          className={cn(
            "type-label inline-flex h-9 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
            row.nextDay ? "bg-raised font-medium text-foreground ring-1 ring-control-border" : "text-muted-foreground ring-1 ring-control-border hover:text-foreground",
          )}
        >
          Next day (N)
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
                    "type-label inline-flex h-9 items-center rounded-md px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    on ? "bg-raised font-medium text-foreground ring-1 ring-control-border" : "text-muted-foreground ring-1 ring-control-border hover:text-foreground",
                  )}
                >
                  {dir === "long" ? "Long (B)" : "Short (S)"}
                </button>
              );
            })}
          </div>
        </div>
        {text("entry", "Entry", { mono: true, width: "w-28" })}
        {text("stop", "Stop", { mono: true, width: "w-28" })}
        {text("target", "Target (optional)", { mono: true, width: "w-28" })}
        {text("exit", "Exit", { mono: true, width: "w-28" })}
        <Button type="submit" disabled={busy} aria-keyshortcuts="Enter" className="ml-auto self-end">
          {busy ? "Saving…" : "Save"} <kbd aria-hidden className="type-micro ml-1 font-mono">Enter</kbd>
        </Button>
      </form>

      {FIELD_ORDER.some((k) => shown(k)) ? (
        <ul className="type-label flex flex-col gap-1 text-ochre">
          {FIELD_ORDER.filter((k) => shown(k)).map((k) => (
            <li key={k} id={`${id}-${k}-problem`}>
              {shown(k)}
            </li>
          ))}
        </ul>
      ) : null}

      {/* V1.1 P1-9: the preview is one quiet line under the row, not a card of dashes. */}
      <div role="group" aria-label="Preview" className="flex flex-col gap-1 border-t border-border pt-3">
        <dl className="flex flex-wrap items-start gap-x-8 gap-y-2">
          <Fig label="R after costs">{d?.r ? <RValue value={d.r} /> : "—"}</Fig>
          <Fig label={instrument ? sizeLabels(instrument).Units : "Size"}>
            <span className="font-mono">{sizing && words ? (privacy ? MASK : words.sizeNumber(sizing.lots)) : "—"}</span>
            {sizing && instrument ? <span className="type-label block font-normal text-muted-foreground">{privacy ? null : sizingKindText(sizing.kind, instrument, sizing.lots, moneySymbol)}</span> : null}
          </Fig>
          <Fig label="Risk">
            {sizing ? `${sizing.riskPct.toFixed(2)}%` : "—"}
            {sizing ? <span className="type-label block font-normal text-muted-foreground">of {money(sizing.balanceUsed)}</span> : null}
          </Fig>
          <Fig label="Costs" tip="Commission and fees, in the account's currency: the session's cost per unit when it sets one, else the instrument's own costs.">
            {sizing ? money(sizing.commission + sizing.fee) : "—"}
            {sizing ? <span className="type-label block font-normal text-muted-foreground">{sizing.costSource === "session" ? "the session's cost per unit" : "the instrument's own costs"}</span> : null}
          </Fig>
          <Fig label="Session · window" tip={`Session and window come from the open time in ${zone}.`}>{d ? `${d.session ? d.session.replace(/^\w/, (c) => c.toUpperCase()) : "Outside every session"} · ${d.window ?? "no window"}` : "—"}</Fig>
        </dl>
        {row.nextDay ? <p className="type-label text-muted-foreground">{`Closes on ${dayLabel(closeDate)}.`}</p> : null}
      </div>
      {clockProblem ? <p className="type-label text-ochre">{clockProblem}</p> : null}
      {sizing && (sizing.aboveSessionRisk || overCap) ? (
        <p className="type-label text-ochre">
          {riskNote(sizing)}
        </p>
      ) : null}
      {warnings.length ? (
        <ul className="type-label flex flex-col gap-1 text-ochre">
          {warnings.map((w) => (
            <li key={w}>{w} It still saves.</li>
          ))}
        </ul>
      ) : null}
      {failed ? (
        <p className="type-label text-ochre" role="alert">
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
      </div>
    </section>
  );
}
