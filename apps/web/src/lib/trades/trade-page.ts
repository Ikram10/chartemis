import "server-only";
import { pipValueFor, runningPoints, type RunningPoint } from "@chartemis/core";
import { cache } from "react";
import { loadSelection } from "@/lib/accounts/data";
import type { Currency } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "./input";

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
}

/** The real trade page's data (Phase 4B-iii-b), read on the server for one of the user's trades. */
export interface LiveTrade {
  readonly id: string;
  readonly rev: number;
  readonly symbol: string;
  readonly direction: "long" | "short";
  readonly tradeType: "live" | "missed" | "sample";
  readonly accountName: string;
  readonly currency: Currency;
  /** What the % view divides by: the account's base balance (the Dashboard's starting balance). */
  readonly baseBalance: number;
  readonly breakevenR: number;
  readonly modelName: string | null;
  readonly discretionary: boolean;
  readonly source: "manual" | "ctrader";
  readonly timeZone: string;
  /** "Thu, 19 Nov 2026" in the user's zone. */
  readonly dateLabel: string;
  readonly openTime: string;
  readonly closeTime: string | null;
  readonly entry: number;
  readonly exit: number | null;
  readonly lots: number | null;
  readonly stop: number | null;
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
  readonly window: string | null;
  readonly mae: number | null;
  readonly mfe: number | null;
  readonly fills: readonly LiveFill[];
  /** Money per pip per lot at entry, when known. */
  readonly pipValuePerLot: number | null;
  /** Null when the fills can't be valued (a missed trade, or closes that don't match the lots). */
  readonly running: readonly RunningPoint[] | null;
  readonly prevId: string | null;
  readonly nextId: string | null;
}

const RSTATUS = ["ok", "no-stop", "invalid-stop", "no-pip-value", "missed"] as const;
const one = <T extends string>(v: string, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

const dateLabel = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone }).format(at);
const clock = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone }).format(at);
const when = (at: Date, timeZone: string) => `${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(at)}, ${clock(at, timeZone)}`;

/**
 * One of the user's trades, with its fills and neighbours, or null when it isn't theirs, is archived
 * or doesn't exist. RLS keeps another user's trade out; the archived filter matches the trade list.
 * Prev / next walk the selected accounts (or the trade's own account when it isn't selected), by
 * open time: previous is older, next is newer.
 */
export const loadLiveTrade = cache(async (id: string): Promise<LiveTrade | null> => {
  await requireUser(`/trades/${id}`);
  if (!isUuid(id)) return null;
  const supabase = await createClient();
  const [t, legs, saved, { selection, accounts }] = await Promise.all([
    supabase.from("trades").select("*").eq("id", id).is("archived_at", null).maybeSingle(),
    supabase.from("trade_legs").select("side, at, price, lots, commission, swap, sort").eq("trade_id", id).order("sort").order("at"),
    loadTradingSettings(`/trades/${id}`),
    loadSelection(),
  ]);
  if (t.error || legs.error) throw new Error("Could not read this trade");
  const row = t.data;
  if (!row) return null;
  const account = accounts.find((a) => a.id === row.account_id);
  if (!account) return null;
  const timeZone = settingsOrEmpty(saved).timeZone;

  const scope = selection.accounts.some((a) => a.id === row.account_id) ? selection.accounts.map((a) => a.id) : [row.account_id];
  const neighbour = (older: boolean) =>
    supabase
      .from("trades")
      .select("id")
      .in("account_id", scope)
      .is("archived_at", null)
      // Quoted, so the time's "+00:00" and dots are read as one value; ties on the second break by id.
      .or(older ? `opened_at.lt."${row.opened_at}",and(opened_at.eq."${row.opened_at}",id.lt.${row.id})` : `opened_at.gt."${row.opened_at}",and(opened_at.eq."${row.opened_at}",id.gt.${row.id})`)
      .order("opened_at", { ascending: !older })
      .order("id", { ascending: !older })
      .limit(1)
      .maybeSingle();
  const [prev, next, model] = await Promise.all([
    neighbour(true),
    neighbour(false),
    row.model_id ? supabase.from("models").select("name").eq("id", row.model_id).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (prev.error || next.error || model.error) throw new Error("Could not read this trade");

  const direction = row.direction === "short" ? "short" : "long";
  const openingSide = direction === "long" ? "buy" : "sell";
  const fills: LiveFill[] = (legs.data ?? []).map((l) => {
    const at = new Date(l.at);
    return {
      side: l.side === "sell" ? "sell" : "buy",
      when: when(at, timeZone),
      time: clock(at, timeZone),
      price: l.price,
      lots: l.lots,
      commission: l.commission,
      swap: l.swap,
      opening: l.side === openingSide,
    };
  });

  const instrument = saved.instruments.find((i) => i.id === row.instrument_id) ?? null;
  // The pip value the stored gross implies, when there are pips; else the instrument's at entry.
  const implied = row.gross !== null && row.pips && row.lots ? row.gross / (row.pips * row.lots) : null;
  const pipValuePerLot = implied ?? (instrument ? pipValueFor(instrument, account.currency, row.entry) : null);

  let running: RunningPoint[] | null = null;
  const entries = fills.filter((f) => f.opening);
  const exits = fills.filter((f) => !f.opening);
  if (row.trade_type !== "missed" && instrument && pipValuePerLot !== null && row.net !== null && row.lots && entries.length && exits.length) {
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
    }
  }

  const opened = new Date(row.opened_at);
  return {
    id: row.id,
    rev: row.rev,
    symbol: row.symbol,
    direction,
    tradeType: one(row.trade_type, ["live", "missed", "sample"] as const, "live"),
    accountName: account.name,
    currency: account.currency,
    baseBalance: account.baseBalance,
    breakevenR: account.breakevenR,
    modelName: model.data?.name ?? null,
    discretionary: row.discretionary,
    source: row.source === "ctrader" ? "ctrader" : "manual",
    timeZone,
    dateLabel: dateLabel(opened, timeZone),
    openTime: clock(opened, timeZone),
    closeTime: row.closed_at ? clock(new Date(row.closed_at), timeZone) : null,
    entry: row.entry,
    exit: row.exit,
    lots: row.lots,
    stop: row.stop,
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
    window: row.window,
    mae: row.mae,
    mfe: row.mfe,
    fills,
    pipValuePerLot,
    running,
    prevId: prev.data?.id ?? null,
    nextId: next.data?.id ?? null,
  };
});
