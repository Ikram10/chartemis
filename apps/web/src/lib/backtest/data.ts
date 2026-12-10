import "server-only";
import { activeGroups, EXIT_REASONS, presentRuleHash, type CurrencyRates, type ExitReason, type TradingModel } from "@chartemis/core";
import { cache } from "react";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { byReplay, type BacktestTrade } from "./figures";
import { ratesOf } from "./rates";
import { backtestTypeIds } from "@/lib/accounts/selection";

/**
 * Backtesting reads (Phase 6B): your backtest accounts, your sessions (0027) and the trades on those
 * accounts with their stored grades. Reads only, scoped by RLS; the caller's sign-in is checked first.
 */

export interface LiveSession {
  readonly id: string;
  readonly name: string;
  readonly accountId: string;
  readonly accountName: string;
  /** The account's currency symbol, for the costs per lot. */
  readonly moneySymbol: string;
  readonly modelId: string;
  readonly modelName: string;
  readonly studiedOn: string;
  readonly rangeFrom: string;
  readonly rangeTo: string;
  readonly symbol: string | null;
  readonly riskPct: number | null;
  /** Cost per unit for every trade (an override); null = each instrument's own costs (V1.2 P0-3). */
  readonly commissionPerLot: number | null;
  /** Fixed rates into the account's currency, one per foreign currency (V1.2 P0-4); locked once used. */
  readonly fxRates: CurrencyRates;
  /** The account's currency, which the rates convert into; null when the account can't be read. */
  readonly accountCurrency: string | null;
  readonly targetTrades: number | null;
  /** The zone the chart shows (0032); null = yours. */
  readonly chartZone: string | null;
  readonly archived: boolean;
  readonly rev: number;
  /** Trades in the session (any, archived ones apart): its model and account are then locked (guardrails 3, 4). */
  readonly hasTrades: boolean;
}

export interface BacktestData {
  readonly accounts: readonly { readonly id: string; readonly name: string; readonly active: boolean; readonly currency: string }[];
  readonly models: readonly { readonly id: string; readonly name: string; readonly archived: boolean }[];
  /** Each model's present-rules hash (Q193), by model id; a model whose rules couldn't be read is absent. */
  readonly presentHashes: ReadonlyMap<string, string>;
  /** Each model's present (active) rule ids, for the drift's "no longer in the model" (Q-D). */
  readonly presentRuleIds: ReadonlyMap<string, ReadonlySet<string>>;
  /** Newest first. */
  readonly sessions: readonly LiveSession[];
  /** Every live trade on a backtest account, in replay order, numbered within its session. */
  readonly trades: readonly BacktestTrade[];
  /** More than BACKTEST_TRADES_CAP backtest trades: the oldest aren't read. */
  readonly capped: boolean;
  /** False when the grades couldn't be read: the trades show without them. */
  readonly gradesRead: boolean;
  readonly yourRiskPct: number | null;
  /** Your active instruments, for a session's default symbol and the rates it needs (their value currency). */
  readonly instruments: readonly { readonly symbol: string; readonly label: string; readonly valueCurrency: string }[];
  readonly timeZone: string;
}

/** The most backtest trades one page reads. */
export const BACKTEST_TRADES_CAP = 5000;
const PAGE = 1000;
type TradeRow = { id: string; account_id: string; backtest_session_id: string | null; symbol: string; direction: string; opened_at: string; closed_at: string | null; r: number | null; exit_reason: string | null };

export const loadBacktest = cache(async (pathname: string): Promise<BacktestData> => {
  await requireUser(pathname);
  const supabase = await createClient();
  const [types, accounts, settings, models, sessions, library] = await Promise.all([
    loadAccountTypes(),
    loadAccounts(),
    loadTradingSettings(pathname),
    supabase.from("models").select("id, name, archived_at").order("sort").order("name"),
    supabase.from("backtest_sessions").select("*").order("created_at", { ascending: false }).limit(1000),
    // The models' present rules, for the active rule set (Q193); a failed read only loses that label.
    loadLibrary(pathname).catch(() => null),
  ]);
  if (models.error || sessions.error) throw new Error("Could not read your backtest sessions");
  const backtestTypes = backtestTypeIds(types);
  const btAccounts = accounts.filter((a) => backtestTypes.has(a.typeId));
  const accountName = new Map(accounts.map((a) => [a.id, a.name]));
  const symbolOf = new Map(accounts.map((a) => [a.id, CURRENCY_SYMBOL[a.currency]]));
  const currencyOf = new Map(accounts.map((a) => [a.id, a.currency as string]));
  const breakevenOf = new Map(accounts.map((a) => [a.id, a.breakevenR]));
  const modelName = new Map(models.data.map((m) => [m.id, m.name]));

  const ids = btAccounts.map((a) => a.id);
  // Newest first, page by page (PostgREST's 1000-row cap), one row past the cap so "more" can be told
  // from exactly the cap; past it the oldest trades are left out and the page says so.
  const rows: TradeRow[] = [];
  let capped = false;
  for (let from = 0; ids.length && from <= BACKTEST_TRADES_CAP; from += PAGE) {
    const { data, error } = await supabase
      .from("trades")
      .select("id, account_id, backtest_session_id, symbol, direction, opened_at, closed_at, r, exit_reason")
      .in("account_id", ids)
      .eq("trade_type", "live")
      .is("archived_at", null)
      .not("closed_at", "is", null)
      .order("opened_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, Math.min(from + PAGE - 1, BACKTEST_TRADES_CAP));
    if (error || !data) throw new Error("Could not read your backtest trades");
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  if (rows.length > BACKTEST_TRADES_CAP) {
    rows.length = BACKTEST_TRADES_CAP;
    capped = true;
  }
  const reviews = await tryLoadReviews(rows.map((t) => t.id));

  const counter = new Map<string, number>();
  const trades = rows
    .map(
      (t): BacktestTrade => ({
        id: t.id,
        side: "backtest",
        session: t.backtest_session_id,
        n: 0,
        symbol: t.symbol,
        direction: t.direction === "short" ? "short" : "long",
        openedAt: t.opened_at,
        closedAt: t.closed_at!,
        r: t.r,
        exitReason: (EXIT_REASONS as readonly (string | null)[]).includes(t.exit_reason) ? (t.exit_reason as ExitReason) : null,
        breakevenR: breakevenOf.get(t.account_id),
        snapshot: reviews?.get(t.id)?.snapshot ?? null,
        aPlus: reviews?.get(t.id)?.aPlus ?? false,
      }),
    )
    .sort(byReplay)
    .map((t) => {
      const key = t.session ?? "none";
      const n = (counter.get(key) ?? 0) + 1;
      counter.set(key, n);
      return { ...t, n };
    });
  // Guardrails 3 and 4 lock a session with any trade (missed, open or archived too) or import, as 0027
  // counts them: the trades read above, plus the few others and the imports.
  const [otherTrades, imports] = await Promise.all([
    supabase.from("trades").select("backtest_session_id").not("backtest_session_id", "is", null).or("archived_at.not.is.null,trade_type.neq.live,closed_at.is.null").limit(1000),
    supabase.from("imports").select("backtest_session_id").not("backtest_session_id", "is", null).limit(1000),
  ]);
  if (otherTrades.error || imports.error) throw new Error("Could not read your backtest sessions");
  const used = new Set([...trades.flatMap((t) => (t.session ? [t.session] : [])), ...[...otherTrades.data, ...imports.data].flatMap((x) => (x.backtest_session_id ? [x.backtest_session_id] : []))]);
  const saved = settingsOrEmpty(settings);

  return {
    accounts: btAccounts.map((a) => ({ id: a.id, name: a.name, active: a.status === "active", currency: a.currency })),
    models: models.data.map((m) => ({ id: m.id, name: m.name, archived: m.archived_at !== null })),
    ...presentRulesOf(library?.entries.map((e) => e.model) ?? []),
    sessions: sessions.data.map((s) => ({
      id: s.id,
      name: s.name,
      accountId: s.account_id,
      accountName: accountName.get(s.account_id) ?? "—",
      moneySymbol: symbolOf.get(s.account_id) ?? "",
      modelId: s.model_id,
      modelName: modelName.get(s.model_id) ?? "—",
      studiedOn: s.studied_on,
      rangeFrom: s.range_from,
      rangeTo: s.range_to,
      symbol: s.symbol,
      riskPct: s.risk_pct,
      commissionPerLot: s.commission_per_lot,
      fxRates: ratesOf(s.fx_rates),
      accountCurrency: currencyOf.get(s.account_id) ?? null,
      targetTrades: s.target_trades,
      chartZone: s.chart_zone,
      archived: s.archived_at !== null,
      rev: s.rev,
      hasTrades: used.has(s.id),
    })),
    trades,
    capped,
    gradesRead: reviews !== null,
    yourRiskPct: saved.risk.maxRiskPct,
    instruments: (settings?.instruments ?? []).filter((i) => !i.archived).map((i) => ({ symbol: i.symbol, label: i.label, valueCurrency: i.pipValue.currency ?? "USD" })),
    timeZone: saved.timeZone,
  };
});

/** Each model's present-rules hash (Q193) and present rule ids; a model whose rules can't be hashed is left out. */
export function presentRulesOf(models: readonly TradingModel[]): Pick<BacktestData, "presentHashes" | "presentRuleIds"> {
  const presentHashes = new Map<string, string>();
  const presentRuleIds = new Map<string, ReadonlySet<string>>();
  for (const m of models) {
    presentRuleIds.set(m.id, new Set(activeGroups(m).flatMap((g) => g.rules.map((r) => r.id))));
    try {
      presentHashes.set(m.id, presentRuleHash(m));
    } catch {
      // Left out: its active set falls back to the newest graded, labelled so.
    }
  }
  return { presentHashes, presentRuleIds };
}
