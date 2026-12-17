import "server-only";
import { EXIT_REASONS, pipValueFor, runningPoints, type ExitReason, type Instrument, type RunningPoint } from "@chartemis/core";
import { ratesOf, ratesOfTradeFx } from "@/lib/backtest/rates";
import { cache } from "react";
import { loadSelection } from "@/lib/accounts/data";
import type { Currency } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { priceDigitsOf } from "@/components/trade/price-format";
import { isUuid } from "./input";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { changedSince, type StoredReview } from "@/lib/grading/stored";
import { gradeView, type GradeView } from "@/lib/grading/view";
import { neighbourScope } from "./neighbours";

/** One fill as the Executions tab shows it, in the user's zone. */
export interface LiveFill {
  readonly side: "buy" | "sell";
  /** "19 Nov 2026, 08:42:00" in the user's zone. */
  readonly when: string;
  readonly time: string;
  readonly price: number;
  readonly lots: number;
  readonly commission: number;
  readonly swap: number;
  /** An opening fill: the trade's own side. */
  readonly opening: boolean;
  /** A close's gross money at the entry rate's pip value; null on an opening fill or with no pip value. */
  readonly gross: number | null;
}

/** Why running P&L can't be drawn, in words the page can say. */
export type NoRunning = "missed" | "lots-mismatch" | "no-instrument" | "no-pip-value";

/** The real trade page's data (Phase 4B-iii-b), read on the server for one of the user's trades. */
export interface LiveTrade {
  readonly id: string;
  readonly rev: number;
  readonly symbol: string;
  readonly direction: "long" | "short";
  readonly tradeType: "live" | "missed" | "sample";
  /** The backtest session the trade belongs to (0027): grading it returns there. */
  readonly backtestSessionId?: string | null;
  readonly accountName: string;
  /** An archived account's trades can't be changed (0020). */
  readonly accountActive: boolean;
  readonly currency: Currency;
  /** What the % view divides by: the account's base balance (the Dashboard's starting balance). */
  readonly baseBalance: number;
  readonly breakevenR: number;
  readonly modelName: string | null;
  readonly modelSlug: string | null;
  /** The stored grade, drawn from its snapshot (4C-ii); null when not graded yet. */
  readonly grade: LiveGrade | null;
  /** The grade couldn't be read just now (the rest of the page still shows). */
  readonly gradeUnread?: boolean;
  readonly discretionary: boolean;
  readonly source: "manual" | "ctrader";
  readonly timeZone: string;
  /** "Thu, 19 Nov 2026" in the user's zone. */
  readonly dateLabel: string;
  readonly openTime: string;
  /** The close's clock time, with its date when it closed on another day. */
  readonly closeTime: string | null;
  /** "1h 15m" from open to close. */
  readonly held: string | null;
  readonly entry: number;
  readonly exit: number | null;
  /** How the last exit happened, named on a typed backtest trade (0032); null when not named. */
  readonly exitReason: ExitReason | null;
  readonly lots: number | null;
  readonly stop: number | null;
  /** Where the stop came from (0037): typed or confirmed by you, the broker's own record, read from a closing row, or none. */
  readonly stopSource: StopSource | null;
  readonly target: number | null;
  readonly rStatus: "ok" | "no-stop" | "invalid-stop" | "no-pip-value" | "missed";
  readonly r: number | null;
  readonly risk: number | null;
  readonly plannedR: number | null;
  readonly gross: number | null;
  readonly commission: number;
  readonly swap: number;
  readonly net: number | null;
  readonly pips: number | null;
  readonly session: string | null;
  /** The session as your settings name it ("London"), for prose. */
  readonly sessionLabel: string | null;
  readonly window: string | null;
  readonly mae: number | null;
  readonly mfe: number | null;
  readonly fills: readonly LiveFill[];
  /** Money per pip per lot at entry, when known. */
  readonly pipValuePerLot: number | null;
  /** The instrument's pip value at the entry rate (never implied from the result): the figure a stop correction saves R on. */
  readonly entryPipValuePerLot: number | null;
  /** A live trade's ECB conversion (Q115 reopened, 0039): 1 `from` = `rate` in the account's currency, on `date`. */
  readonly fx: { readonly from: string; readonly rate: number; readonly date: string } | null;
  /** Decimals the instrument's prices are quoted to. */
  readonly priceDigits: number;
  /** The instrument's pip (tick, point) size; null when it isn't in your instruments. */
  readonly pipSize: number | null;
  /** The instrument's size and step words (V1.2 P0-2: a lot in pips unless it says otherwise). */
  readonly sizeSpec: Pick<Instrument, "unit" | "stepName" | "sizeStep" | "minSize">;
  /** False when the trade's instrument isn't in your instruments: sizes and steps read as lots and pips, and the page says so (V1.2 P2-a). */
  readonly instrumentKnown: boolean;
  /** Null when the fills can't be valued; `noRunning` says why. */
  readonly running: readonly RunningPoint[] | null;
  readonly noRunning: NoRunning | null;
  /** How many imports this trade's closes came from (2 or more: a position that gained closes later, Q123). */
  readonly closeImports: number;
  /** The newest import's file when this trade came from it and it can still be undone: typing MAE / MFE ends that Undo. */
  readonly undoableImport: string | null;
  readonly prevId: string | null;
  readonly nextId: string | null;
}

export interface LiveGrade {
  /** Null for a discretionary trade graded with no model. */
  readonly view: GradeView | null;
  readonly verdict: StoredReview["verdict"];
  readonly aPlus: boolean;
  readonly tags: StoredReview["tags"];
  readonly emotion: string | null;
  /** Your own 1–5 execution rating (0036); null when not rated. */
  readonly executionStars: number | null;
  /** "27 Nov 2026" in the user's zone is formatted by the page from this ISO instant. */
  readonly gradedAt: string;
  /** Q134: new closes joined (or the trade was edited) since it was graded. */
  readonly changedSince: boolean;
}

const gradeOf = (review: StoredReview | undefined, trade: Parameters<typeof changedSince>[1]): LiveGrade | null =>
  review
    ? {
        view: review.snapshot ? gradeView(review.snapshot, review) : null,
        verdict: review.verdict,
        aPlus: review.aPlus,
        tags: review.tags,
        emotion: review.emotion,
        executionStars: review.executionStars,
        gradedAt: review.gradedAt,
        changedSince: changedSince(review, trade),
      }
    : null;

export type StopSource = "typed" | "broker" | "inferred";
const STOP_SOURCES: readonly StopSource[] = ["typed", "broker", "inferred"];
const RSTATUS = ["ok", "no-stop", "invalid-stop", "no-pip-value", "missed"] as const;
const one = <T extends string>(v: string, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

const dateLabel = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone }).format(at);
const clock = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone }).format(at);
const dayOf = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(at);
const heldFor = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m === 0) return "<1m";
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const rem = m % 60;
  return [d ? `${d}d` : "", h ? `${h}h` : "", rem ? `${rem}m` : ""].filter(Boolean).join(" ");
};
const when = (at: Date, timeZone: string) => `${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(at)}, ${clock(at, timeZone)}`;

/**
 * One of the user's trades, with its fills and neighbours, or null when it isn't theirs, is archived
 * or doesn't exist. RLS keeps another user's trade out; the archived filter matches the trade list.
 * Prev / next walk the selected live accounts (or the trade's own account when it isn't selected), and a
 * backtest trade its own session (`neighbourScope`), by
 * open time: previous is older, next is newer.
 */
export const loadLiveTrade = cache(async (id: string): Promise<LiveTrade | null> => {
  await requireUser(`/trades/${id}`);
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const [t, legs, saved, { selection, accounts }] = await Promise.all([
    supabase.from("trades").select("*").eq("id", id).is("archived_at", null).maybeSingle(),
    // 1000 is PostgREST's cap; a typed trade has at most 50 fills, and a full page is refused below.
    supabase.from("trade_legs").select("side, at, price, lots, commission, swap, sort, import_id").eq("trade_id", id).order("sort").order("at").limit(1000),
    loadTradingSettings(`/trades/${id}`),
    loadSelection(),
  ]);
  if (t.error || legs.error || (legs.data?.length ?? 0) >= 1000) throw new Error("Could not read this trade");
  const row = t.data;
  if (!row) return null;
  const account = accounts.find((a) => a.id === row.account_id);
  if (!account) return null;
  const timeZone = settingsOrEmpty(saved).timeZone;

  const scope = neighbourScope(row, selection.accounts.map((a) => a.id));
  // A session's closed trades step in replay order, as its list numbers them (guardrail 2: opened, closed,
  // id); quick entry is HH:MM, so trades opened in the same minute are common there.
  const replay = scope.sessionId !== null && row.closed_at !== null;
  const neighbour = (older: boolean) => {
    const base = supabase.from("trades").select("id").in("account_id", [...scope.accountIds]).is("archived_at", null);
    // A session's trade stays in its session; any other never steps onto a session's trade (V1.2 P0-1).
    const scoped = scope.sessionId ? base.eq("backtest_session_id", scope.sessionId).not("closed_at", "is", null) : base.is("backtest_session_id", null);
    const [lt, op] = older ? ["lt", false] : ["gt", true];
    // Quoted, so the time's "+00:00" and dots are read as one value; ties on the second break by id.
    const keyset = replay
      ? `opened_at.${lt}."${row.opened_at}",and(opened_at.eq."${row.opened_at}",closed_at.${lt}."${row.closed_at}"),and(opened_at.eq."${row.opened_at}",closed_at.eq."${row.closed_at}",id.${lt}.${row.id})`
      : `opened_at.${lt}."${row.opened_at}",and(opened_at.eq."${row.opened_at}",id.${lt}.${row.id})`;
    const ordered = scoped.or(keyset).order("opened_at", { ascending: op });
    return (replay ? ordered.order("closed_at", { ascending: op }) : ordered).order("id", { ascending: op }).limit(1).maybeSingle();
  };
  const [prev, next, model, newest, reviews, sessionRow] = await Promise.all([
    neighbour(true),
    neighbour(false),
    row.model_id ? supabase.from("models").select("name, slug").eq("id", row.model_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
    // Only the newest import that isn't undone can be undone (0018).
    supabase.from("imports").select("id, file_name").is("undone_at", null).order("seq", { ascending: false }).limit(1).maybeSingle(),
    tryLoadReviews([row.id]),
    // A session trade's rates (V1.2 P0-4), for its pip value when the stored gross can't imply one.
    row.backtest_session_id ? supabase.from("backtest_sessions").select("fx_rates").eq("id", row.backtest_session_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (prev.error || next.error || model.error || newest.error) throw new Error("Could not read this trade");

  const direction = row.direction === "short" ? "short" : "long";
  const openingSide = direction === "long" ? "buy" : "sell";
  const instrument = saved.instruments.find((i) => i.id === row.instrument_id) ?? null;
  // The pip value the stored gross implies, when there are pips; else the instrument's at entry.
  const implied = row.gross !== null && row.pips && row.lots ? row.gross / (row.pips * row.lots) : null;
  // The instrument's pip value at the entry rate: what a stop correction saves R on (stop-actions,
  // through grading's data), so the trade page previews a correction on the same figure.
  const entryPipValuePerLot = instrument ? pipValueFor(instrument, account.currency, row.entry, !sessionRow.error && sessionRow.data ? ratesOf(sessionRow.data.fx_rates) : ratesOfTradeFx(row.fx)) : null;
  const pipValuePerLot = implied ?? entryPipValuePerLot;
  const sign = direction === "long" ? 1 : -1;
  const fills: LiveFill[] = (legs.data ?? []).map((l) => {
    const at = new Date(l.at);
    const opening = l.side === openingSide;
    return {
      side: l.side === "sell" ? "sell" : "buy",
      when: when(at, timeZone),
      time: clock(at, timeZone),
      price: l.price,
      lots: l.lots,
      commission: l.commission,
      swap: l.swap,
      opening,
      gross: opening || !instrument || pipValuePerLot === null ? null : Math.round(((sign * (l.price - row.entry)) / instrument.pipSize) * l.lots * pipValuePerLot * 100) / 100,
    };
  });

  let running: RunningPoint[] | null = null;
  let noRunning: NoRunning | null = null;
  const entries = fills.filter((f) => f.opening);
  const exits = fills.filter((f) => !f.opening);
  if (row.trade_type === "missed") noRunning = "missed";
  else if (!instrument) noRunning = "no-instrument";
  else if (pipValuePerLot === null) noRunning = "no-pip-value";
  else if (row.net === null || !row.lots || !entries.length || !exits.length) noRunning = "lots-mismatch";
  else {
    try {
      const costs = fills.reduce((s, f) => s + f.commission, 0);
      running = runningPoints({
        direction,
        entry: row.entry,
        entryTime: entries[0]!.time,
        lots: row.lots,
        pipSize: instrument.pipSize,
        pipValuePerLot,
        costs,
        exits: exits.map((e, i) => ({ time: e.time, label: exits.length === 1 ? "Exit" : i === exits.length - 1 ? "Final exit" : `Partial ${i + 1}`, price: e.price, lots: e.lots })),
        net: row.net,
      });
    } catch {
      // Closes that don't add up to the position (a part still open, Q123) can't be valued.
      running = null;
      noRunning = "lots-mismatch";
    }
  }
  const closed = row.closed_at ? new Date(row.closed_at) : null;
  const sessionDef = row.session ? settingsOrEmpty(saved).sessions.find((x) => x.id === row.session || x.label?.toLowerCase() === row.session) : null;
  const legImports = new Set((legs.data ?? []).flatMap((l) => (l.import_id ? [l.import_id] : [])));
  const fromNewest = newest.data && (row.import_id === newest.data.id || legImports.has(newest.data.id)) ? newest.data.file_name : null;

  const opened = new Date(row.opened_at);
  return {
    id: row.id,
    rev: row.rev,
    symbol: row.symbol,
    direction,
    tradeType: one(row.trade_type, ["live", "missed", "sample"] as const, "live"),
    backtestSessionId: row.backtest_session_id ?? null,
    accountName: account.name,
    accountActive: account.status === "active",
    currency: account.currency,
    baseBalance: account.baseBalance,
    breakevenR: account.breakevenR,
    modelName: model.data?.name ?? null,
    modelSlug: model.data?.slug ?? null,
    grade: reviews ? gradeOf(reviews.get(row.id), { r: row.r, net: row.net, lots: row.lots, closedAt: row.closed_at }) : null,
    gradeUnread: reviews === null,
    discretionary: row.discretionary,
    source: row.source === "ctrader" ? "ctrader" : "manual",
    timeZone,
    dateLabel: dateLabel(opened, timeZone),
    openTime: clock(opened, timeZone),
    closeTime: closed ? (dayOf(closed, timeZone) === dayOf(opened, timeZone) ? clock(closed, timeZone) : when(closed, timeZone)) : null,
    held: closed ? heldFor(closed.getTime() - opened.getTime()) : null,
    entry: row.entry,
    exit: row.exit,
    exitReason: (EXIT_REASONS as readonly (string | null)[]).includes(row.exit_reason) ? (row.exit_reason as ExitReason) : null,
    lots: row.lots,
    stop: row.stop,
    stopSource: row.stop === null ? null : (STOP_SOURCES as readonly (string | null)[]).includes(row.stop_source) ? (row.stop_source as StopSource) : "inferred",
    target: row.target,
    rStatus: one(row.r_status, RSTATUS, "no-stop"),
    r: row.r,
    risk: row.risk,
    plannedR: row.planned_r,
    gross: row.gross,
    commission: row.commission,
    swap: row.swap,
    net: row.net,
    pips: row.pips,
    session: row.session,
    sessionLabel: row.session ? (sessionDef?.label ?? row.session.replace(/\b\w/g, (c) => c.toUpperCase())) : null,
    window: row.window,
    mae: row.mae,
    mfe: row.mfe,
    fills,
    pipValuePerLot,
    fx: tradeFxOf(row.fx),
    priceDigits: instrument ? priceDigitsOf(instrument.pipSize) : 5,
    pipSize: instrument ? instrument.pipSize : null,
    entryPipValuePerLot,
    instrumentKnown: instrument !== null,
    sizeSpec: { unit: instrument?.unit, stepName: instrument?.stepName, sizeStep: instrument?.sizeStep, minSize: instrument?.minSize },
    running,
    noRunning,
    closeImports: legImports.size,
    undoableImport: fromNewest,
    prevId: prev.data?.id ?? null,
    nextId: next.data?.id ?? null,
  };
});

/** The stored ECB rate as the page shows it, or null (none, or not one 0039 would store). */
function tradeFxOf(v: unknown): LiveTrade["fx"] {
  const rates = ratesOfTradeFx(v);
  const from = Object.keys(rates)[0];
  const date = (v as { date?: unknown } | null)?.date;
  return from && typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { from, rate: rates[from]!, date } : null;
}
