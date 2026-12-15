import "server-only";
import { ratesOf, ratesOfTradeFx } from "@/lib/backtest/rates";
import { checkExcursionFills, NOTIONAL_BALANCE, pipValueFor, zonedWallTimeToUtc, type RResult, type RiskSettings, type RuleResult, type TagLibrary, type TradingModel } from "@chartemis/core";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { CURRENCY_SYMBOL, type AccountForm } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database.types";
import { readAll } from "@/lib/trades/ledger";
import type { GradeTrade, PreviousGrade } from "./engine";
import { balanceBefore, reducedRiskAt, type EquityEvent } from "./equity";
import { changedSince } from "./stored";
import { parseDraft, type ServerDraft } from "./server-drafts";

/** Ungraded trades in the queue at most; recent graded ones kept for re-grading (Q136). */
export const GRADE_QUEUE_MAX = 50;
const REGRADE_RECENT = 50;
/** The newest trades read for the queue. */
const WINDOW = 500;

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
  /** Every ungraded live trade among the newest read, for "50 of N". */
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

const all = async <T,>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> => {
  const rows = await readAll(page);
  // A failed read, or more than the reader takes: never a silent partial (balances and risk % depend on it).
  if (!rows) throw new Error("Could not read your trades to grade");
  return rows;
};

/**
 * Your trades as the grading panel reads them. Reads only.
 * - Without `only`: the queue (live, ungraded, newest first) and recent graded ones, on the selected accounts.
 * - With `only`: that one trade of yours, on any of your accounts (the save reads just it).
 * A trade whose pip value is in another currency (Q115) has no R and no stop can give it one yet: it
 * is counted, not offered.
 */
export async function loadGradingData(only?: string): Promise<LiveGradingData> {
  const user = await requireUser("/grade");
  const supabase = await createClient();
  const [{ selection, accounts }, library, saved, cap, types] = await Promise.all([
    loadSelection(),
    loadLibrary("/grade"),
    loadTradingSettings("/grade"),
    supabase.from("trading_settings").select("risk_cap_mistake_tag_id").maybeSingle(),
    loadAccountTypes(),
  ]);
  const backtestTypes = backtestTypeIds(types);
  if (cap.error) throw new Error("Could not read your trades to grade");
  const settings = settingsOrEmpty(saved);
  const tz = settings.timeZone;
  const pool: readonly AccountForm[] = only ? accounts : selection.accounts;
  const accountIds = pool.map((a) => a.id);
  const models = library.entries.filter((e) => !e.model.archived).map((e) => e.model);
  const base = {
    trades: {},
    models,
    library: library.library,
    risk: settings.risk,
    capMistakeTagId: cap.data?.risk_cap_mistake_tag_id ?? null,
    history: [],
    queue: [],
    queueTotal: 0,
    graded: [],
    needPipValue: 0,
    draftKey: `chartemis-grade-drafts:${user.id}`,
    serverDrafts: {},
    hasSettings: saved.settings !== null,
  };
  if (!accountIds.length) return base;

  let rows: TradeRow[];
  if (only) {
    const one = await supabase.from("trades").select("*").eq("id", only).in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").maybeSingle();
    if (one.error) throw new Error("Could not read your trades to grade");
    rows = one.data ? [one.data] : [];
  } else {
    const many = await supabase.from("trades").select("*").in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").order("opened_at", { ascending: false }).order("id").limit(WINDOW);
    if (many.error || !many.data) throw new Error("Could not read your trades to grade");
    rows = many.data;
  }
  const needPipValue = rows.filter((t) => t.r_status === "no-pip-value").length;
  rows = rows.filter((t) => t.r_status !== "no-pip-value");
  const ids = rows.map((t) => t.id);
  if (!ids.length) return { ...base, needPipValue };
  // One trade: only its own account's ledger is needed (a busy backtest account stays under the read cap).
  const ledgerIds = only ? [rows[0]!.account_id] : accountIds;

  // A session trade's pip value converts at its session's rates (V1.2 P0-4), as it was sized and saved;
  // a live one at the ECB rate stored on it (Q115 reopened, 0039).
  const sessionIds = [...new Set(rows.flatMap((t) => (t.backtest_session_id ? [t.backtest_session_id] : [])))];
  const [reviews, results, tagRows, legs, closed, txs, sessionRates, drafts] = await Promise.all([
    all<Pick<Tables<"trade_reviews">, "trade_id" | "model_id" | "discretionary" | "emotion" | "execution_stars" | "graded_at" | "graded_r" | "graded_net" | "graded_lots" | "graded_closed_at">>((f, t) =>
      supabase.from("trade_reviews").select("trade_id, model_id, discretionary, emotion, execution_stars, graded_at, graded_r, graded_net, graded_lots, graded_closed_at").in("trade_id", ids).order("trade_id").range(f, t),
    ),
    all<Pick<Tables<"trade_rule_results">, "trade_id" | "rule_id" | "result" | "reason">>((f, t) =>
      supabase.from("trade_rule_results").select("trade_id, rule_id, result, reason").in("trade_id", ids).order("trade_id").order("rule_id").range(f, t),
    ),
    all<Pick<Tables<"trade_tags">, "trade_id" | "tag_id">>((f, t) => supabase.from("trade_tags").select("trade_id, tag_id").in("trade_id", ids).order("trade_id").order("tag_id").range(f, t)),
    all<Pick<Tables<"trade_legs">, "trade_id" | "side" | "price">>((f, t) => supabase.from("trade_legs").select("trade_id, side, price").in("trade_id", ids).order("trade_id").order("id").range(f, t)),
    // Every closed live trade on these accounts, for the balance and the drawdown rule before each trade.
    all<Pick<TradeRow, "id" | "account_id" | "backtest_session_id" | "closed_at" | "net">>((f, t) =>
      supabase.from("trades").select("id, account_id, backtest_session_id, closed_at, net").in("account_id", ledgerIds).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("id").range(f, t),
    ),
    all<Pick<Tables<"prop_transactions">, "account_id" | "kind" | "amount" | "occurred_on">>((f, t) =>
      supabase.from("prop_transactions").select("account_id, kind, amount, occurred_on").in("account_id", ledgerIds).order("id").range(f, t),
    ),
    sessionIds.length ? supabase.from("backtest_sessions").select("id, fx_rates").in("id", sessionIds) : Promise.resolve({ data: [] as { id: string; fx_rates: unknown }[], error: null }),
    // Drafts are a convenience: an unread one leaves this browser's own copy, never the page down.
    all<Pick<Tables<"grading_drafts">, "trade_id" | "body" | "rev">>((f, t) => supabase.from("grading_drafts").select("trade_id, body, rev").in("trade_id", ids).order("trade_id").range(f, t)).catch(() => null),
  ]);
  const serverDrafts: Record<string, ServerDraft> = {};
  for (const x of drafts ?? []) {
    const body = parseDraft(x.body);
    if (body) serverDrafts[x.trade_id] = { body, rev: x.rev };
  }
  // An unread session leaves its trades with no converted pip value (their risk shows as not known),
  // never the page down.
  const ratesOfSession = new Map((sessionRates.error ? [] : (sessionRates.data ?? [])).map((x) => [x.id, ratesOf(x.fx_rates)]));

  const reviewOf = new Map(reviews.map((r) => [r.trade_id, r]));
  const legsOf = new Map<string, { side: string; price: number }[]>();
  for (const l of legs) legsOf.set(l.trade_id, [...(legsOf.get(l.trade_id) ?? []), l]);
  const instrumentOf = new Map(saved.instruments.map((i) => [i.id, i]));
  const accountOf = new Map(pool.map((a) => [a.id, a]));
  const eventsOf = new Map<string, EquityEvent[]>();
  const push = (accountId: string, e: EquityEvent) => eventsOf.set(accountId, [...(eventsOf.get(accountId) ?? []), e]);
  // Q190: a session sizes on its own running balance, so its trades also make a path of their own.
  const sessionEventsOf = new Map<string, EquityEvent[]>();
  for (const x of closed) {
    if (!x.closed_at || x.net === null) continue;
    const e: EquityEvent = { at: new Date(x.closed_at).getTime(), kind: "trade", amount: x.net };
    push(x.account_id, e);
    if (x.backtest_session_id) sessionEventsOf.set(x.backtest_session_id, [...(sessionEventsOf.get(x.backtest_session_id) ?? []), e]);
  }
  for (const x of txs) {
    const kind = x.kind === "payout" || x.kind === "reset" ? x.kind : "fee";
    // A transaction counts at the start of its date in your zone, as the ledger (Q81).
    const [y, m, d] = x.occurred_on.split("-").map(Number) as [number, number, number];
    push(x.account_id, { at: zonedWallTimeToUtc(y, m, d, 0, 0, tz).getTime(), kind, amount: x.amount });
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
          results: Object.fromEntries(results.filter((x) => x.trade_id === t.id).map((x) => [x.rule_id, x.result as RuleResult])),
          reasons: Object.fromEntries(results.filter((x) => x.trade_id === t.id && x.reason).map((x) => [x.rule_id, x.reason!])),
          tagIds: tagRows.filter((x) => x.trade_id === t.id).map((x) => x.tag_id),
          emotion: (review.emotion as PreviousGrade["emotion"]) ?? null,
          executionStars: review.execution_stars ?? null,
          gradedOn: day(new Date(review.graded_at), tz),
          // Q134: the same check as the trade page (lib/grading/stored).
          changedSince: changedSince({ gradedAs: { r: review.graded_r, net: review.graded_net, lots: review.graded_lots, closedAt: review.graded_closed_at } }, { r: t.r, net: t.net, lots: t.lots, closedAt: t.closed_at }),
        }
      : null;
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
      // Risk uses the pip value at the entry rate (19 Nov decision), as Add trade and Import do.
      pipValuePerLot: pipValueFor(instrument, account.currency, t.entry, t.backtest_session_id ? ratesOfSession.get(t.backtest_session_id) : ratesOfTradeFx(t.fx)),
      rResult: rResultOf(t, instrument.pipSize),
      balanceBefore: balance > 0 ? balance : backtest ? NOTIONAL_BALANCE : null,
      excursionIssues: excursion && !excursion.ok ? excursion.issues : [],
      loggedModelId: t.model_id,
      lockedModelId: t.backtest_session_id ? t.model_id : null,
      moneySymbol: CURRENCY_SYMBOL[account.currency],
      rev: t.rev,
      breakevenR: account.breakevenR,
      reducedRisk: backtest ? false : reducedRiskAt(account.baseBalance, events, opened.getTime(), settings.risk.drawdown),
      loggedDiscretionary: t.discretionary,
      previous,
    };
  }

  // V1.1 P1-7: trades imported with no usable stop come first ("Stop needed"), so an import never
  // waits on stops typed one by one; each group stays newest first.
  const needsStop = (t: (typeof rows)[number]) => t.r_status === "no-stop" || t.r_status === "invalid-stop";
  const ungraded = rows.filter((t) => !reviewOf.has(t.id) && trades[t.id]).sort((a, b) => Number(needsStop(b)) - Number(needsStop(a)));
  // Your grades among the trades read, oldest first, for the model suggestion (same pair and session).
  const rowOf = new Map(rows.map((t) => [t.id, t]));
  const history = [...reviews]
    .sort((a, b) => (a.graded_at < b.graded_at ? -1 : 1))
    .flatMap((r) => (rowOf.has(r.trade_id) ? [{ pair: rowOf.get(r.trade_id)!.symbol, session: rowOf.get(r.trade_id)!.session, modelId: r.model_id, gradedAt: r.graded_at }] : []));

  return {
    ...base,
    trades,
    history,
    queue: ungraded.slice(0, GRADE_QUEUE_MAX).map((t) => t.id),
    queueTotal: ungraded.length,
    graded: rows.filter((t) => reviewOf.has(t.id) && trades[t.id]).slice(0, REGRADE_RECENT).map((t) => t.id),
    needPipValue,
    serverDrafts: drafts === null ? null : serverDrafts,
  };
}
