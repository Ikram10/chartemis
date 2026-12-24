import { pairLabel } from "@/lib/format";
import "server-only";
import { ratesOf, ratesOfTradeFx } from "@/lib/backtest/rates";
import { checkExcursionFills, NOTIONAL_BALANCE, pipValueFor, zonedWallTimeToUtc, type RResult, type RiskSettings, type RuleResult, type TagLibrary, type TradingModel } from "@chartemis/core";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { CURRENCY_SYMBOL, type AccountForm } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { byTradeIds } from "@/lib/analytics/dataset";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { HISTORY_LIMIT, loadBalanceTrades } from "@/lib/trades/history-read";
import { readAll } from "@/lib/trades/ledger";
import type { GradeTrade, PreviousGrade } from "./engine";
import { balanceBefore, reducedRiskAt, type EquityEvent } from "./equity";
import { changedSince } from "./stored";
import { parseDraft, type ServerDraft } from "./server-drafts";

/** Ungraded trades in the queue at most; recent graded ones kept for re-grading (Q136). */
export const GRADE_QUEUE_MAX = 50;
const REGRADE_RECENT = 50;
/** The newest grades read for the model suggestion. */
const HISTORY = 500;
/** Check stops: the newest of each kind of stop it asks about. */
export const STOPS_MAX = 500;
const NEEDS_STOP = ["no-stop", "invalid-stop"];

/** The serialisable part of a grading source; the client adds the save. */
export interface LiveGradingData {
  readonly trades: Readonly<Record<string, GradeTrade>>;
  readonly models: readonly TradingModel[];
  readonly library: TagLibrary;
  readonly risk: RiskSettings;
  readonly capMistakeTagId: string | null;
  readonly history: readonly { readonly pair: string; readonly session: string | null; readonly modelId: string | null; readonly gradedAt: string }[];
  /** Ungraded, newest first (at most GRADE_QUEUE_MAX). */
  readonly queue: readonly string[];
  /** Every ungraded live trade on the selected accounts (as `countToGrade`), for "50 of N". */
  readonly queueTotal: number;
  /** Graded before: they can be opened to grade again. */
  readonly graded: readonly string[];
  /** Live trades waiting for a pip value in the account's currency (Q115): not gradable yet. */
  readonly needPipValue: number;
  /** Keeps this user's drafts apart in a shared browser (Q137). */
  readonly draftKey: string;
  /** Drafts kept on the server (0038), so a grade started on another device can be finished here. */
  readonly serverDrafts: Readonly<Record<string, ServerDraft>> | null;
  readonly hasSettings: boolean;
}

type TradeRow = Tables<"trades">;

const dateLabel = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone }).format(at);
const chip = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone }).format(at).replace(",", "");
const clock = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone }).format(at);
const day = (at: Date, timeZone: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(at);

/** The trade's stored R as core's `RResult` (R, risk and net worked out by core when saved). */
function rResultOf(t: TradeRow, pipSize: number): RResult {
  if (t.r_status === "ok" && t.r !== null && t.risk !== null && t.net !== null) {
    const costs = t.commission + t.swap;
    const stopPips = t.stop !== null ? Math.abs(t.entry - t.stop) / pipSize : 0;
    return { kind: "ok", r: t.r, grossR: (t.gross ?? t.net + costs) / t.risk, costR: costs / t.risk, risk: t.risk, stopPips, netPnl: t.net };
  }
  if (t.r_status === "invalid-stop") return { kind: "invalid-stop", reason: t.stop !== null && Math.abs(t.stop - t.entry) < 1e-9 ? "stop-equals-entry" : "stop-on-profit-side" };
  return { kind: "no-stop" };
}

const all = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>, max?: number): Promise<T[]> => {
  const rows = await readAll(page, max);
  // A failed read, or more than the reader takes: never a silent partial (balances and risk % depend on it).
  if (!rows) throw new Error("Could not read your trades to grade");
  return rows;
};

const groupBy = <T,>(rows: readonly T[], key: (row: T) => string): ReadonlyMap<string, T[]> => {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const list = out.get(key(row));
    if (list) list.push(row);
    else out.set(key(row), [row]);
  }
  return out;
};

/** Your settings, models and accounts, read once for any of the loads below. */
async function loadContext(pathname: string) {
  const user = await requireUser(pathname);
  const supabase = await createClient();
  const [{ selection, accounts }, library, saved, cap, types] = await Promise.all([
    loadSelection(),
    loadLibrary("/grade"),
    loadTradingSettings("/grade"),
    supabase.from("trading_settings").select("risk_cap_mistake_tag_id").maybeSingle(),
    loadAccountTypes(),
  ]);
  if (cap.error) throw new Error("Could not read your trades to grade");
  return { user, supabase, selection, accounts, library, saved, capMistakeTagId: cap.data?.risk_cap_mistake_tag_id ?? null, backtestTypes: backtestTypeIds(types), settings: settingsOrEmpty(saved) };
}
type Context = Awaited<ReturnType<typeof loadContext>>;

/**
 * These trades as the grading panel and Check stops read them, with what their figures need: fills, a
 * saved grade, and the balance before each. `detail: false` (Check stops) leaves out the answers, tags
 * and fills that only the panel shows. Ids go 100 at a time, so a long list never fails as one address.
 */
async function buildTrades(ctx: Context, rows: readonly TradeRow[], pool: readonly AccountForm[], detail: boolean): Promise<Record<string, GradeTrade>> {
  if (!rows.length) return {};
  const { supabase, saved, settings, backtestTypes } = ctx;
  const tz = settings.timeZone;
  const ids = rows.map((t) => t.id);
  // Only these trades' own accounts' ledgers are needed (a busy backtest account stays under the read cap).
  const ledgerIds = [...new Set(rows.map((t) => t.account_id))];
  // A session trade's pip value converts at its session's rates (V1.2 P0-4), as it was sized and saved;
  // a live one at the ECB rate stored on it (Q115 reopened, 0039).
  const sessionIds = [...new Set(rows.flatMap((t) => (t.backtest_session_id ? [t.backtest_session_id] : [])))];
  const [reviews, results, tagRows, legs, closed, txs, sessionRates] = await Promise.all([
    byTradeIds(ids, (chunk) => (f, t) =>
      supabase.from("trade_reviews").select("trade_id, model_id, discretionary, emotion, execution_stars, graded_at, graded_r, graded_net, graded_lots, graded_closed_at").in("trade_id", chunk).order("trade_id").range(f, t),
    ),
    detail ? byTradeIds(ids, (chunk) => (f, t) => supabase.from("trade_rule_results").select("trade_id, rule_id, result, reason").in("trade_id", chunk).order("trade_id").order("rule_id").range(f, t)) : [],
    detail ? byTradeIds(ids, (chunk) => (f, t) => supabase.from("trade_tags").select("trade_id, tag_id").in("trade_id", chunk).order("trade_id").order("tag_id").range(f, t)) : [],
    detail ? byTradeIds(ids, (chunk) => (f, t) => supabase.from("trade_legs").select("trade_id, side, price").in("trade_id", chunk).order("trade_id").order("id").range(f, t)) : [],
    // Every closed live trade on these accounts, for the balance and the drawdown rule before each trade.
    // Check stops is live only, so it shares the balances its page has already read, in one read however long the history.
    detail
      ? all<Pick<TradeRow, "id" | "account_id" | "backtest_session_id" | "closed_at" | "net">>(
          (f, t) =>
            supabase.from("trades").select("id, account_id, backtest_session_id, closed_at, net").in("account_id", ledgerIds).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("closed_at").order("id").range(f, t),
          HISTORY_LIMIT,
        )
      : loadBalanceTrades(pool.map((a) => a.id)).then((list) => list.map((x) => ({ ...x, backtest_session_id: null }))),
    all<Pick<Tables<"prop_transactions">, "account_id" | "kind" | "amount" | "occurred_on">>((f, t) =>
      supabase.from("prop_transactions").select("account_id, kind, amount, occurred_on").in("account_id", ledgerIds).order("id").range(f, t),
    ),
    sessionIds.length ? supabase.from("backtest_sessions").select("id, fx_rates").in("id", sessionIds) : Promise.resolve({ data: [] as { id: string; fx_rates: unknown }[], error: null }),
  ]);
  // An unread session leaves its trades with no converted pip value (their risk shows as not known),
  // never the page down.
  const ratesOfSession = new Map((sessionRates.error ? [] : (sessionRates.data ?? [])).map((x) => [x.id, ratesOf(x.fx_rates)]));

  const reviewOf = new Map(reviews.map((r) => [r.trade_id, r]));
  const legsOf = groupBy(legs, (l) => l.trade_id);
  const resultsOf = groupBy(results, (x) => x.trade_id);
  const tagsOf = groupBy(tagRows, (x) => x.trade_id);
  const instrumentOf = new Map(saved.instruments.map((i) => [i.id, i]));
  const accountOf = new Map(pool.map((a) => [a.id, a]));
  const eventsOf = new Map<string, EquityEvent[]>();
  // Added in place: a new list per trade would copy a long history once for every trade in it.
  const add = (map: Map<string, EquityEvent[]>, key: string, e: EquityEvent) => {
    const list = map.get(key);
    if (list) list.push(e);
    else map.set(key, [e]);
  };
  // Q190: a session sizes on its own running balance, so its trades also make a path of their own.
  const sessionEventsOf = new Map<string, EquityEvent[]>();
  for (const x of closed) {
    if (!x.closed_at || x.net === null) continue;
    const e: EquityEvent = { at: new Date(x.closed_at).getTime(), kind: "trade", amount: x.net };
    add(eventsOf, x.account_id, e);
    if (x.backtest_session_id) add(sessionEventsOf, x.backtest_session_id, e);
  }
  for (const x of txs) {
    const kind = x.kind === "payout" || x.kind === "reset" ? x.kind : "fee";
    // A transaction counts at the start of its date in your zone, as the ledger (Q81).
    const [y, m, d] = x.occurred_on.split("-").map(Number) as [number, number, number];
    add(eventsOf, x.account_id, { at: zonedWallTimeToUtc(y, m, d, 0, 0, tz).getTime(), kind, amount: x.amount });
  }

  const trades: Record<string, GradeTrade> = {};
  for (const t of rows) {
    const account = accountOf.get(t.account_id);
    const instrument = instrumentOf.get(t.instrument_id);
    if (!account || !instrument || t.net === null || t.lots === null || !t.closed_at) continue;
    const opened = new Date(t.opened_at);
    const events = eventsOf.get(account.id) ?? [];
    // The balance just before this trade opened, on the ledger's rules (payouts, resets; fees never).
    // Q190: a session trade is checked on the balance stored when it was sized (0034), else, for one
    // saved before, on its session's running balance (lib/backtest/workbench `sessionEvents`).
    const balance = t.backtest_session_id
      ? (t.sized_balance ?? balanceBefore(account.baseBalance, sessionEventsOf.get(t.backtest_session_id) ?? [], opened.getTime()))
      : balanceBefore(account.baseBalance, events, opened.getTime());
    const fills = legsOf.get(t.id) ?? [];
    const opening = t.direction === "long" ? "buy" : "sell";
    const entries = fills.filter((f) => f.side === opening).map((f) => f.price);
    const exits = fills.filter((f) => f.side !== opening).map((f) => f.price);
    const excursion = t.mae !== null && t.mfe !== null && entries.length && exits.length ? checkExcursionFills({ direction: t.direction === "short" ? "short" : "long", entries, exits, mae: t.mae, mfe: t.mfe }) : null;
    const review = reviewOf.get(t.id);
    // Q183: a backtest trade's risk is checked on the balance it was sized on (above, else the
    // notional 10,000 of quick entry), with no −5% drawdown cut; guardrail 6: its session's model only.
    const backtest = backtestTypes.has(account.typeId);
    const previous: PreviousGrade | null = review
      ? {
          modelId: review.model_id,
          discretionary: review.discretionary,
          results: Object.fromEntries((resultsOf.get(t.id) ?? []).map((x) => [x.rule_id, x.result as RuleResult])),
          reasons: Object.fromEntries((resultsOf.get(t.id) ?? []).filter((x) => x.reason).map((x) => [x.rule_id, x.reason!])),
          tagIds: (tagsOf.get(t.id) ?? []).map((x) => x.tag_id),
          emotion: (review.emotion as PreviousGrade["emotion"]) ?? null,
          executionStars: review.execution_stars ?? null,
          gradedOn: day(new Date(review.graded_at), tz),
          // Q134: the same check as the trade page (lib/grading/stored).
          changedSince: changedSince({ gradedAs: { r: review.graded_r, net: review.graded_net, lots: review.graded_lots, closedAt: review.graded_closed_at } }, { r: t.r, net: t.net, lots: t.lots, closedAt: t.closed_at }),
        }
      : null;
    trades[t.id] = {
      slug: t.id,
      chipLabel: `${chip(opened, tz)} · ${pairLabel(t.symbol)}`,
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
      // Risk uses the pip value at the entry rate (19 Nov decision), as Add trade and Import do.
      pipValuePerLot: pipValueFor(instrument, account.currency, t.entry, t.backtest_session_id ? ratesOfSession.get(t.backtest_session_id) : ratesOfTradeFx(t.fx)),
      rResult: rResultOf(t, instrument.pipSize),
      balanceBefore: balance > 0 ? balance : backtest ? NOTIONAL_BALANCE : null,
      excursionIssues: excursion && !excursion.ok ? excursion.issues : [],
      loggedModelId: t.model_id,
      lockedModelId: t.backtest_session_id ? t.model_id : null,
      backtest,
      moneySymbol: CURRENCY_SYMBOL[account.currency],
      rev: t.rev,
      breakevenR: account.breakevenR,
      reducedRisk: backtest ? false : reducedRiskAt(account.baseBalance, events, opened.getTime(), settings.risk.drawdown),
      loggedDiscretionary: t.discretionary,
      previous,
    };
  }
  return trades;
}

/** What the panel needs beside its trades, with nothing in the queue. */
function baseOf(ctx: Context): LiveGradingData {
  return {
    trades: {},
    models: ctx.library.entries.filter((e) => !e.model.archived).map((e) => e.model),
    library: ctx.library.library,
    risk: ctx.settings.risk,
    capMistakeTagId: ctx.capMistakeTagId,
    history: [],
    queue: [],
    queueTotal: 0,
    graded: [],
    needPipValue: 0,
    draftKey: `chartemis-grade-drafts:${ctx.user.id}`,
    serverDrafts: {},
    hasSettings: ctx.saved.settings !== null,
  };
}

/** Drafts are a convenience: an unread one leaves this browser's own copy (null), never the page down. */
async function readDrafts({ supabase }: Context, ids: readonly string[]): Promise<Record<string, ServerDraft> | null> {
  const rows = await byTradeIds(ids, (chunk) => (f, t) => supabase.from("grading_drafts").select("trade_id, body, rev").in("trade_id", chunk).order("trade_id").range(f, t)).catch(() => null);
  if (!rows) return null;
  const out: Record<string, ServerDraft> = {};
  for (const x of rows) {
    const body = parseDraft(x.body);
    if (body) out[x.trade_id] = { body, rev: x.rev };
  }
  return out;
}

/**
 * Your trades as the grading panel reads them. Reads only.
 * - Without `only`: the queue (live, ungraded, newest first) and recent graded ones, on the selected accounts.
 * - With `only`: that one trade of yours, on any of your accounts, however old (the save reads just it).
 * The database picks the ungraded trades, so the queue is whole however many you have graded.
 * A trade whose pip value is in another currency (Q115) has no R and no stop can give it one yet: it
 * is counted, not offered.
 */
export async function loadGradingData(only?: string): Promise<LiveGradingData> {
  const ctx = await loadContext("/grade");
  const { supabase, selection, accounts } = ctx;
  const pool: readonly AccountForm[] = only ? accounts : selection.accounts;
  const accountIds = pool.map((a) => a.id);
  const base = baseOf(ctx);
  if (!accountIds.length) return base;
  const failed = () => new Error("Could not read your trades to grade");

  if (only) {
    const one = await supabase.from("trades").select("*").eq("id", only).in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").maybeSingle();
    if (one.error) throw failed();
    if (!one.data) return base;
    if (one.data.r_status === "no-pip-value") return { ...base, needPipValue: 1 };
    const [trades, serverDrafts] = await Promise.all([buildTrades(ctx, [one.data], pool, true), readDrafts(ctx, [only])]);
    const known = Boolean(trades[only]);
    const graded = known && trades[only]!.previous !== null;
    return { ...base, trades, serverDrafts, queue: known && !graded ? [only] : [], queueTotal: known && !graded ? 1 : 0, graded: graded ? [only] : [] };
  }

  // The same trades `countToGrade` counts, so the queue and the menu's number agree.
  const ungraded = () =>
    supabase
      .from("trades")
      .select("*, trade_reviews(trade_id)", { count: "exact" })
      .in("account_id", accountIds)
      .is("archived_at", null)
      .eq("trade_type", "live")
      .not("closed_at", "is", null)
      .not("net", "is", null)
      .not("lots", "is", null)
      .neq("r_status", "no-pip-value")
      .is("trade_reviews", null)
      .order("opened_at", { ascending: false })
      .order("id")
      .limit(GRADE_QUEUE_MAX);
  const [needStop, ready, recent, waiting, past] = await Promise.all([
    // V1.1 P1-7: trades imported with no usable stop come first ("Stop needed"), so an import never
    // waits on stops typed one by one; each group stays newest first.
    ungraded().in("r_status", NEEDS_STOP),
    ungraded().not("r_status", "in", `(${NEEDS_STOP.join(",")})`),
    supabase
      .from("trades")
      .select("*, trade_reviews!inner(trade_id)")
      .in("account_id", accountIds)
      .is("archived_at", null)
      .eq("trade_type", "live")
      .not("closed_at", "is", null)
      .not("net", "is", null)
      .not("lots", "is", null)
      .neq("r_status", "no-pip-value")
      .order("opened_at", { ascending: false })
      .order("id")
      .limit(REGRADE_RECENT),
    supabase.from("trades").select("id", { count: "exact", head: true }).in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").eq("r_status", "no-pip-value"),
    // Your newest grades, for the model suggestion (same pair and session).
    supabase
      .from("trade_reviews")
      .select("model_id, graded_at, trades!inner(symbol, session)")
      .in("trades.account_id", accountIds)
      .is("trades.archived_at", null)
      .eq("trades.trade_type", "live")
      .order("graded_at", { ascending: false })
      .limit(HISTORY),
  ]);
  if (needStop.error || ready.error || recent.error || waiting.error || past.error) throw failed();
  const queued = [...needStop.data, ...ready.data].slice(0, GRADE_QUEUE_MAX);
  const rows = [...queued, ...recent.data];
  const [trades, serverDrafts] = await Promise.all([buildTrades(ctx, rows, pool, true), readDrafts(ctx, rows.map((t) => t.id))]);
  return {
    ...base,
    trades,
    history: past.data.map((r) => ({ pair: r.trades.symbol, session: r.trades.session, modelId: r.model_id, gradedAt: r.graded_at })).reverse(),
    queue: queued.filter((t) => trades[t.id]).map((t) => t.id),
    queueTotal: (needStop.count ?? 0) + (ready.count ?? 0),
    graded: recent.data.filter((t) => trades[t.id]).map((t) => t.id),
    needPipValue: waiting.count ?? 0,
    serverDrafts,
  };
}

/** The trades Check stops asks about: unconfirmed imported stops, and trades with no usable stop, on the live selection. */
export async function loadStopTrades(pathname: string): Promise<{ readonly trades: Readonly<Record<string, GradeTrade>>; readonly rows: readonly TradeRow[]; readonly risk: RiskSettings; readonly unconfirmed: number; readonly unconfirmedRead: number; readonly missingUnread: number }> {
  const ctx = await loadContext(pathname);
  const pool = ctx.selection.accounts;
  const accountIds = pool.map((a) => a.id);
  if (!accountIds.length) return { trades: {}, rows: [], risk: ctx.settings.risk, unconfirmed: 0, unconfirmedRead: 0, missingUnread: 0 };
  const live = () =>
    ctx.supabase.from("trades").select("*", { count: "exact" }).in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("opened_at", { ascending: false }).order("id").limit(STOPS_MAX);
  const [unconfirmed, missing] = await Promise.all([
    live().neq("source", "manual").eq("stop_source", "inferred").neq("r_status", "no-pip-value"),
    live().in("r_status", NEEDS_STOP),
  ]);
  if (unconfirmed.error || missing.error) throw new Error("Could not read your stops");
  // A trade can be both: its imported stop is unconfirmed and on the wrong side.
  const rows = [...new Map([...unconfirmed.data, ...missing.data].map((t) => [t.id, t])).values()].sort((a, b) => (a.opened_at < b.opened_at ? 1 : -1));
  return {
    trades: await buildTrades(ctx, rows, pool, false),
    rows,
    risk: ctx.settings.risk,
    unconfirmed: unconfirmed.count ?? unconfirmed.data.length,
    unconfirmedRead: unconfirmed.data.length,
    missingUnread: Math.max(0, (missing.count ?? 0) - missing.data.length),
  };
}
