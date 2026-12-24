import "server-only";
import { tagsForTrade } from "@chartemis/core";
import { cache } from "react";
import type { EntryContext } from "@/components/entry/entry-context";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { loadForUser, requireUser } from "@/lib/auth/user";
import { byTradeIds, type LiveTrade } from "@/lib/analytics/dataset";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { gradeView, ratingOf } from "@/lib/grading/view";
import { HISTORY_LIMIT, loadTradeHistory } from "./history-read";
import { readAll } from "./ledger";
import { listRowOf } from "./list-rows";
import { tradeFromRow, type TradeListRow } from "./mapping";
import { excursionBreaks } from "@/lib/grading/data-flag";
import { ratesOf } from "@/lib/backtest/rates";
import { instrumentSpec, pipValueCurrency } from "@chartemis/core";
import { latestEcbRates } from "@/lib/fx/ecb";

/** What Add trade offers: the user's active accounts, instruments and models, and their settings. Reads only. */
export const loadEntryContext = cache(async (pathname: string): Promise<EntryContext & { readonly selectedAccountId: string | null; readonly hasSettings: boolean }> => {
  // The sign-in check first, so no read (or the library's first-visit seed) can beat its redirect.
  await requireUser(pathname);
  const supabase = await createClient();
  const [saved, library, { accounts, selection }, types, sessionRows] = await Promise.all([
    loadTradingSettings(pathname),
    loadLibrary(pathname),
    loadSelection(),
    loadAccountTypes(),
    supabase.from("backtest_sessions").select("id, name, account_id, model_id, symbol, commission_per_lot, fx_rates, range_from, range_to").is("archived_at", null).order("created_at", { ascending: false }).limit(1000),
  ]);
  if (sessionRows.error) throw new Error("Could not read your backtest sessions");
  const backtestTypes = backtestTypeIds(types);
  const active = accounts.filter((a) => a.status === "active");
  const models = library.entries.filter((e) => !e.model.archived).map((e) => e.model);
  const liveModels = new Set(models.map((m) => m.id));
  const settings = settingsOrEmpty(saved);
  const instruments = saved.instruments.filter((i) => !i.archived);
  const pairOf = new Map(instruments.map((i) => [i.symbol.replace(/\W/g, "").toUpperCase(), i.id]));
  const moneyOf = new Map(accounts.map((a) => [a.id, CURRENCY_SYMBOL[a.currency]]));
  // Q115 reopened (0039): the ECB's latest rates, read only when a live account's currency differs
  // from an instrument's pip value currency, so the form can show R; a failed read shows none.
  const liveCurrencies = [...new Set(active.filter((a) => !backtestTypes.has(a.typeId)).map((a) => a.currency.toUpperCase()))];
  const pipCurrencies = new Set(instruments.map((i) => pipValueCurrency(i)));
  const liveRates = liveCurrencies.some((c) => [...pipCurrencies].some((p) => p !== c)) ? await latestEcbRates(liveCurrencies) : {};
  return {
    liveRates,
    accounts: active.map((a) => ({ id: a.id, label: a.name, currency: a.currency, backtest: backtestTypes.has(a.typeId) })),
    // Sessions open for new trades (Q181): not archived, and on a model that isn't archived (0027 refuses both).
    sessions: sessionRows.data
      .filter((r) => liveModels.has(r.model_id))
      .map((r) => ({
        id: r.id,
        label: r.name,
        accountId: r.account_id,
        modelId: r.model_id,
        pair: r.symbol ? (pairOf.get(r.symbol.replace(/\W/g, "").toUpperCase()) ?? null) : null,
        // Null = each instrument's own costs (V1.2 P0-3): Add trade offers the instrument's instead.
        costLabel: r.commission_per_lot === null ? null : `${moneyOf.get(r.account_id) ?? ""}${r.commission_per_lot} per unit`,
        costPerLot: r.commission_per_lot === null ? null : Number(r.commission_per_lot),
        rates: ratesOf(r.fx_rates),
        range: { from: r.range_from, to: r.range_to },
      })),
    newSessionHref: "/backtest/new",
    instruments: instruments.map((i) => ({ id: i.id, label: i.label, symbol: i.symbol, pipSize: i.pipSize, pipValue: i.pipValue, unit: i.unit, stepName: i.stepName, sizeStep: i.sizeStep, minSize: i.minSize, costs: i.costs })),
    models: models.map((m) => ({ id: m.id, label: m.name })),
    setups: Object.fromEntries(models.map((m) => [m.id, tagsForTrade(library.library, m.id).find((c) => c.kind === "setups")?.tags.map((t) => t.value) ?? []])),
    settings: { timeZone: settings.timeZone, anchorZone: settings.anchorZone, sessions: settings.sessions, executionWindows: settings.executionWindows },
    defaultCurrency: active[0]?.currency ?? "USD",
    zoneLabel: settings.timeZone,
    backHref: "/trades",
    importHref: "/import",
    allowDiscretionary: true,
    // Pre-chosen only when the account selector shows exactly one account; otherwise the user picks.
    selectedAccountId: selection.accounts.length === 1 && selection.accounts[0]!.status === "active" ? selection.accounts[0]!.id : null,
    // Typed times are read in the user's time zone: without saved settings there is none, never a UTC guess.
    hasSettings: saved.settings !== null,
  };
});

/** Each trade's size unit and price step from your instruments (V1.2 P0-2), archived ones included. */
export function withSpecs(rows: readonly TradeListRow[], instruments: readonly (Parameters<typeof instrumentSpec>[0] & { readonly id: string })[]): TradeListRow[] {
  const specOf = new Map(instruments.map((i) => [i.id, instrumentSpec(i)]));
  return rows.map((t) => {
    const spec = specOf.get(t.instrumentId);
    return spec ? { ...t, sizeUnit: spec.unit, stepName: spec.stepName } : t;
  });
}

/**
 * Your trades by id, whatever the header selects (RLS: yours only), for the Notebook's notes whose trade
 * isn't in the live list: a backtest trade's note stays under All notes and opens there (V1.2 P0-1,
 * decision 3). Rows only, no grades. At most 500 ids are read.
 */
export async function loadTradesByIds(ids: readonly string[]): Promise<TradeListRow[]> {
  const wanted = [...new Set(ids)].slice(0, TRADES_PAGE);
  if (!wanted.length) return [];
  const supabase = await createClient();
  const rows: TradeListRow[] = [];
  for (let i = 0; i < wanted.length; i += 100) {
    const trades = await supabase.from("trades").select("*").in("id", wanted.slice(i, i + 100)).is("archived_at", null);
    if (trades.error || !trades.data) throw new Error("Could not read your trades");
    const modelIds = [...new Set(trades.data.flatMap((t) => (t.model_id ? [t.model_id] : [])))];
    const models = modelIds.length ? await supabase.from("models").select("id, name").in("id", modelIds) : { data: [], error: null };
    if (models.error || !models.data) throw new Error("Could not read your trades");
    const names = new Map(models.data.map((m) => [m.id, m.name]));
    rows.push(...trades.data.map((row) => tradeFromRow(row, row.model_id ? (names.get(row.model_id) ?? null) : null)));
  }
  return rows;
}

const TRADES_PAGE = 500;
/** The newest closed trades one history read holds. */
export const MAX_TRADES_READ = HISTORY_LIMIT;
const ID_CHUNK = 100;

/** Reasons are counted per rule, not per trade: far past what any history holds, so none is cut off (Codex, #268). */
const MAX_REASONS = 50 * HISTORY_LIMIT;

/** The reasons typed on missed rules, by trade; null when they couldn't be read, which the list says. */
async function loadReasons(): Promise<ReadonlyMap<string, Record<string, string>> | null> {
  const supabase = await createClient();
  const rows = await readAll((f, t) => supabase.from("trade_rule_results").select("trade_id, rule_id, reason").not("reason", "is", null).order("trade_id").order("rule_id").range(f, t), MAX_REASONS).catch(() => null);
  if (!rows) return null;
  const out = new Map<string, Record<string, string>>();
  for (const x of rows) if (x.reason) out.set(x.trade_id, { ...out.get(x.trade_id), [x.rule_id]: x.reason });
  return out;
}

/**
 * All selected accounts' trades, newest open first: the closed ones with their grades and tags from
 * the compact history the page's figures already read (0042), and the missed and sample ones, which it
 * leaves out, by a read of their own.
 */
async function readTrades(pathname: string, accountIds: readonly string[]): Promise<{ readonly rows: TradeListRow[]; readonly capped: boolean; readonly reasonsUnread: boolean }> {
  if (!accountIds.length) return { rows: [], capped: false, reasonsUnread: false };
  const supabase = await createClient();
  const [history, others, reasons, { entries, library }] = await Promise.all([
    loadTradeHistory(accountIds),
    readAll((f, t) => supabase.from("trades").select("*").in("account_id", [...accountIds]).neq("trade_type", "live").is("archived_at", null).order("opened_at", { ascending: false }).order("id").range(f, t), HISTORY_LIMIT),
    loadReasons(),
    loadLibrary(pathname),
  ]);
  if (!others) throw new Error("Could not read your trades");
  // Q80: the laurel waits for a usable R and an MAE / MFE that keeps Q6, as on the trade page.
  const broken = await excursionBreaks(history.trades.filter((t) => t.grade)).catch(() => null);
  const names = new Map(entries.map((e) => [e.model.id, e.model.name]));
  const modelName = (id: string) => names.get(id) ?? null;
  const tagOf = new Map(library.flatMap((c) => c.tags.map((t) => [t.id, { value: t.value, category: c.label }] as const)));
  const rows = [
    ...history.trades.map((t) => listRowOf(t, { modelName, tagOf, reasons: reasons ?? new Map(), broken })),
    ...others.map((t) => ({ ...tradeFromRow(t, t.model_id ? modelName(t.model_id) : null), graded: false, rating: null })),
  ];
  const opened = new Map(rows.map((t) => [t.id, Date.parse(t.openedAt)]));
  rows.sort((a, b) => opened.get(b.id)! - opened.get(a.id)! || b.id.localeCompare(a.id));
  return { rows, capped: history.more, reasonsUnread: reasons === null };
}

/** The same rows with each trade's source and revision, which confirming its stop needs and the history leaves out. */
export async function withRevisions(rows: readonly TradeListRow[]): Promise<TradeListRow[]> {
  const db = await createClient();
  const read = await byTradeIds(rows.filter((t) => t.rev === undefined).map((t) => t.id), (ids) => (f, t) => db.from("trades").select("id, rev, source").in("id", ids).order("id").range(f, t));
  const by = new Map(read.map((t) => [t.id, t]));
  return rows.map((t) => {
    const found = by.get(t.id);
    return found ? { ...t, rev: found.rev, source: found.source === "ctrader" ? "ctrader" : "manual" } : t;
  });
}

/** Hydrate exactly these matches (the weekly review's, or an Evidence sheet's, N05), without reapplying the selector or a second, open-date cap. */
export async function journalRows(pathname: string, matches: readonly LiveTrade[]): Promise<TradeListRow[]> {
  await requireUser(pathname);
  const db = await createClient();
  const accounts = new Map(matches.map((t) => [t.id, t.accountId]));
  const rows = await byTradeIds([...accounts.keys()], (ids) => (from, to) =>
    db.from("trades").select("*").in("id", ids).eq("trade_type", "live").is("archived_at", null).is("backtest_session_id", null).range(from, to));
  const trades = rows.filter((t) => accounts.get(t.id) === t.account_id && !t.backtest_session_id)
    .sort((a, b) => b.opened_at.localeCompare(a.opened_at) || b.id.localeCompare(a.id));
  const saved = await loadTradingSettings(pathname);
  return withSpecs(await listRows(trades), saved.instruments);
}

async function listRows(tradeRows: Parameters<typeof tradeFromRow>[0][]): Promise<TradeListRow[]> {
  const supabase = await createClient();
  // Only the models these trades use (archived ones included: a trade keeps its model), chunked safely.
  const ids = [...new Set(tradeRows.flatMap((t) => (t.model_id ? [t.model_id] : [])))];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += ID_CHUNK) {
    const models = await supabase.from("models").select("id, name").in("id", ids.slice(i, i + ID_CHUNK));
    if (models.error || !models.data) throw new Error("Could not read your trades");
    for (const m of models.data) names.set(m.id, m.name);
  }
  // The stored grades of the trades listed (4C-ii): if they can't be read, the list still shows.
  const live = tradeRows.filter((t) => t.trade_type === "live");
  const reviews = await tryLoadReviews(live.map((t) => t.id));
  // Q80: the laurel waits for a usable R and an MAE / MFE that keeps Q6, as on the trade page.
  const broken = reviews ? await excursionBreaks(live.filter((t) => reviews.has(t.id))).catch(() => null) : null;
  return tradeRows.map((row) => {
    const base = tradeFromRow(row, row.model_id ? (names.get(row.model_id) ?? null) : null);
    if (!reviews) return base;
    const review = reviews.get(row.id);
    const dataFlag = row.r_status !== "ok" || row.r === null || broken === null || broken.has(row.id);
    const setupTag = review?.tags.find((tg) => tg.category.toLowerCase() === "setups")?.value ?? null;
    const tagValues = review?.tags.length ? review.tags.map((tg) => tg.value) : undefined;
    return {
      ...base,
      graded: !!review,
      rating: review?.snapshot ? ratingOf(gradeView(review.snapshot, review), dataFlag, review.executionStars) : null,
      setupTag,
      tagValues,
    };
  });
}

/** The selected accounts' trades, newest first. Reads only. */
export const loadTrades = cache(async (pathname: string) => {
  await requireUser(pathname);
  const { selection, accounts } = await loadSelection();
  const { data } = await loadForUser(pathname, () => readTrades(pathname, selection.accounts.map((a) => a.id)));
  const saved = await loadTradingSettings(pathname);
  // Each trade's size unit and price step (V1.2 P0-2), so a mix is never summed.
  const trades = withSpecs(data.rows, saved.instruments);
  return { trades, capped: data.capped, reasonsUnread: data.reasonsUnread, accounts, selection, timeZone: settingsOrEmpty(saved).timeZone };
});
