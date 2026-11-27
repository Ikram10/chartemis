import "server-only";
import { accountLedger, checkExcursionFills, pipValueFor, type RResult, type RiskSettings, type TagLibrary, type TradingModel } from "@chartemis/core";
import { loadSelection } from "@/lib/accounts/data";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import type { GradeTrade } from "./engine";

/** Ungraded trades shown at most; and recent graded ones kept for re-grading (Q136). */
export const GRADE_QUEUE_MAX = 50;
const REGRADE_RECENT = 50;

/** The serialisable part of a grading source; the client adds the save. */
export interface LiveGradingData {
  readonly trades: Readonly<Record<string, GradeTrade>>;
  readonly models: readonly TradingModel[];
  readonly library: TagLibrary;
  readonly risk: RiskSettings;
  readonly capMistakeTagId: string | null;
  readonly history: readonly { readonly pair: string; readonly session: string | null; readonly modelId: string | null; readonly gradedAt: string }[];
  /** Ungraded, newest first. */
  readonly queue: readonly string[];
  /** Graded before: they can be opened to grade again. */
  readonly graded: readonly string[];
  /** Keeps this user's drafts apart in a shared browser (Q137). */
  readonly draftKey: string;
  readonly hasSettings: boolean;
}

type TradeRow = Tables<"trades">;
type LegRow = Pick<Tables<"trade_legs">, "trade_id" | "side" | "price">;

const dateLabel = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone }).format(at);
const chip = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(at);
const clock = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone }).format(at);

/** The trade's stored R as core's `RResult`: R, risk and net come from the row (worked out by core when saved). */
function rResultOf(t: TradeRow): RResult {
  if (t.r_status === "ok" && t.r !== null && t.risk !== null && t.net !== null) {
    const costs = t.commission + t.swap;
    return { kind: "ok", r: t.r, grossR: (t.gross ?? t.net + costs) / t.risk, costR: costs / t.risk, risk: t.risk, stopPips: 0, netPnl: t.net };
  }
  if (t.r_status === "invalid-stop") return { kind: "invalid-stop", reason: t.stop !== null && Math.abs(t.stop - t.entry) < 1e-9 ? "stop-equals-entry" : "stop-on-profit-side" };
  return { kind: "no-stop" };
}

/**
 * Your trades as the grading panel reads them: the queue (live, ungraded, newest first) and recent
 * graded ones, on the selected accounts. Reads only. A trade whose pip value is in another currency
 * (Q115) is left out: it has no R and no stop can give it one yet.
 */
export async function loadGradingData(): Promise<LiveGradingData> {
  const user = await requireUser("/grade");
  const supabase = await createClient();
  const [{ selection }, library, saved] = await Promise.all([loadSelection(), loadLibrary("/grade"), loadTradingSettings("/grade")]);
  const settings = settingsOrEmpty(saved);
  const tz = settings.timeZone;
  const accountIds = selection.accounts.map((a) => a.id);
  const models = library.entries.filter((e) => !e.model.archived).map((e) => e.model);

  const empty = { trades: {}, models, library: library.library, risk: settings.risk, capMistakeTagId: null, history: [], queue: [], graded: [], draftKey: `chartemis-grade-drafts:${user.id}`, hasSettings: saved.settings !== null };
  if (!accountIds.length) return empty;

  const [rows, reviews, cap] = await Promise.all([
    supabase.from("trades").select("*").in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").neq("r_status", "no-pip-value").order("opened_at", { ascending: false }).limit(500),
    supabase.from("trade_reviews").select("trade_id, model_id, graded_at").order("graded_at", { ascending: false }).limit(500),
    supabase.from("trading_settings").select("risk_cap_mistake_tag_id").maybeSingle(),
  ]);
  if (rows.error || reviews.error || cap.error) throw new Error("Could not read your trades to grade");
  const graded = new Set((reviews.data ?? []).map((r) => r.trade_id));
  const queueRows = (rows.data ?? []).filter((t) => !graded.has(t.id)).slice(0, GRADE_QUEUE_MAX);
  const gradedRows = (rows.data ?? []).filter((t) => graded.has(t.id)).slice(0, REGRADE_RECENT);
  const picked = [...queueRows, ...gradedRows];

  const [legs, others, txs] = await Promise.all([
    picked.length ? supabase.from("trade_legs").select("trade_id, side, price").in("trade_id", picked.map((t) => t.id)).limit(5000) : Promise.resolve({ data: [] as LegRow[], error: null }),
    // Every live closed trade on those accounts, for the balance before each trade (the ledger).
    supabase.from("trades").select("account_id, closed_at, net, trade_type").in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).limit(5000),
    supabase.from("prop_transactions").select("account_id, kind, amount, occurred_on").in("account_id", accountIds).limit(5000),
  ]);
  if (legs.error || others.error || txs.error) throw new Error("Could not read your trades to grade");

  const legsOf = new Map<string, LegRow[]>();
  for (const l of legs.data ?? []) legsOf.set(l.trade_id, [...(legsOf.get(l.trade_id) ?? []), l]);
  const instrumentOf = new Map(saved.instruments.map((i) => [i.id, i]));
  const accountOf = new Map(selection.accounts.map((a) => [a.id, a]));
  const kind = (k: string): "fee" | "reset" | "payout" => (k === "reset" || k === "payout" ? k : "fee");

  const trades: Record<string, GradeTrade> = {};
  for (const t of picked) {
    const account = accountOf.get(t.account_id);
    const instrument = instrumentOf.get(t.instrument_id);
    if (!account || !instrument || t.net === null || t.lots === null || !t.closed_at) continue;
    const opened = new Date(t.opened_at);
    // The balance just before this trade opened: the ledger up to then (payouts and resets included, Q81).
    const balanceBefore = accountLedger({
      start: account.baseBalance,
      trades: (others.data ?? []).filter((x) => x.account_id === account.id && x.closed_at).map((x) => ({ tradeType: "live" as const, closedAt: new Date(x.closed_at!), net: x.net })),
      transactions: (txs.data ?? []).filter((x) => x.account_id === account.id).map((x) => ({ kind: kind(x.kind), amount: x.amount, date: x.occurred_on })),
      now: new Date(opened.getTime() - 1),
      timeZone: tz,
      dayReset: null,
    }).balance;
    const fills = legsOf.get(t.id) ?? [];
    const opening = t.direction === "long" ? "buy" : "sell";
    const entries = fills.filter((f) => f.side === opening).map((f) => f.price);
    const exits = fills.filter((f) => f.side !== opening).map((f) => f.price);
    const excursion = t.mae !== null && t.mfe !== null && entries.length && exits.length ? checkExcursionFills({ direction: t.direction === "short" ? "short" : "long", entries, exits, mae: t.mae, mfe: t.mfe }) : null;
    const implied = t.gross !== null && t.pips ? t.gross / (t.pips * t.lots) : null;
    trades[t.id] = {
      slug: t.id,
      chipLabel: `${chip(opened, tz)} · ${t.symbol}`,
      pair: t.symbol,
      direction: t.direction === "short" ? "Short" : "Long",
      dateLabel: dateLabel(opened, tz),
      openTime: clock(opened, tz),
      closeTime: clock(new Date(t.closed_at), tz),
      session: t.session,
      window: t.window,
      entry: t.entry,
      stopField: t.stop,
      targetField: t.target,
      net: t.net,
      gross: t.gross ?? t.net + t.commission + t.swap,
      commission: t.commission,
      swap: t.swap,
      lots: t.lots,
      pipSize: instrument.pipSize,
      pipValuePerLot: implied ?? pipValueFor(instrument, account.currency, t.entry),
      rResult: rResultOf(t),
      balanceBefore,
      excursionIssues: excursion && !excursion.ok ? excursion.issues : [],
      loggedModelId: t.model_id,
      moneySymbol: CURRENCY_SYMBOL[account.currency],
      rev: t.rev,
    };
  }

  const symbolOf = new Map((rows.data ?? []).map((t) => [t.id, t] as const));
  const history = [...(reviews.data ?? [])]
    .reverse()
    .flatMap((r) => (symbolOf.has(r.trade_id) ? [{ pair: symbolOf.get(r.trade_id)!.symbol, session: symbolOf.get(r.trade_id)!.session, modelId: r.model_id, gradedAt: r.graded_at }] : []));

  return {
    ...empty,
    trades,
    capMistakeTagId: cap.data?.risk_cap_mistake_tag_id ?? null,
    history,
    queue: queueRows.filter((t) => trades[t.id]).map((t) => t.id),
    graded: gradedRows.filter((t) => trades[t.id]).map((t) => t.id),
  };
}
