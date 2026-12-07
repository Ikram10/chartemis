import "server-only";
import { tagsForTrade } from "@chartemis/core";
import { cache } from "react";
import type { EntryContext } from "@/components/entry/entry-context";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { loadForUser, requireUser } from "@/lib/auth/user";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { tryLoadReviews } from "@/lib/grading/reviews";
import { gradeView, ratingOf } from "@/lib/grading/view";
import { tradeFromRow, type TradeListRow } from "./mapping";
import { excursionBreaks } from "@/lib/grading/data-flag";
import { ratesOf } from "@/lib/backtest/rates";
import { instrumentSpec } from "@chartemis/core";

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
  return {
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

/**
 * Your trades by id, whatever the header selects (RLS: yours only), for the Notebook's notes whose trade
 * isn't in the live list: a backtest trade's note stays under All notes and opens there (V1.2 P0-1,
 * decision 3). Rows only, no grades. At most 500 ids are read.
 */
/** Each trade's size unit and price step from your instruments (V1.2 P0-2), archived ones included. */
export function withSpecs(rows: readonly TradeListRow[], instruments: readonly (Parameters<typeof instrumentSpec>[0] & { readonly id: string })[]): TradeListRow[] {
  const specOf = new Map(instruments.map((i) => [i.id, instrumentSpec(i)]));
  return rows.map((t) => {
    const spec = specOf.get(t.instrumentId);
    return spec ? { ...t, sizeUnit: spec.unit, stepName: spec.stepName } : t;
  });
}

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

/** At most this many trades on one page until the table pages (4B-iii). */
export const TRADES_PAGE = 500;

/** One more than a page is read, so "more than 500" can be told from exactly 500. */
async function readTrades(accountIds: readonly string[]): Promise<TradeListRow[]> {
  if (!accountIds.length) return [];
  const supabase = await createClient();
  const trades = await supabase.from("trades").select("*").in("account_id", [...accountIds]).is("archived_at", null).order("opened_at", { ascending: false }).limit(TRADES_PAGE + 1);
  if (trades.error || !trades.data) throw new Error("Could not read your trades");
  // Only the models these trades use (archived ones included: a trade keeps its model).
  const ids = [...new Set(trades.data.flatMap((t) => (t.model_id ? [t.model_id] : [])))];
  const models = ids.length ? await supabase.from("models").select("id, name").in("id", ids) : { data: [], error: null };
  if (models.error || !models.data) throw new Error("Could not read your trades");
  const names = new Map(models.data.map((m) => [m.id, m.name]));
  // The stored grades of the live trades listed (4C-ii): only each one's rating reaches the page.
  // Grades are one column: if they can't be read, the list still shows, its ratings left unread (undefined).
  const live = trades.data.filter((t) => t.trade_type === "live");
  const reviews = await tryLoadReviews(live.map((t) => t.id));
  // Q80: the laurel waits for a usable R and an MAE / MFE that keeps Q6, as on the trade page.
  const broken = reviews ? await excursionBreaks(live.filter((t) => reviews.has(t.id))).catch(() => null) : null;
  return trades.data.map((row) => {
    const base = tradeFromRow(row, row.model_id ? (names.get(row.model_id) ?? null) : null);
    if (!reviews) return base;
    const review = reviews.get(row.id);
    const dataFlag = row.r_status !== "ok" || row.r === null || broken === null || broken.has(row.id);
    return { ...base, graded: !!review, rating: review?.snapshot ? ratingOf(gradeView(review.snapshot, review), dataFlag) : null };
  });
}

/** The selected accounts' trades, newest first. Reads only. */
export const loadTrades = cache(async (pathname: string) => {
  await requireUser(pathname);
  const { selection, accounts } = await loadSelection();
  const { data } = await loadForUser(pathname, () => readTrades(selection.accounts.map((a) => a.id)));
  const saved = await loadTradingSettings(pathname);
  // Each trade's size unit and price step (V1.2 P0-2), so a mix is never summed.
  const trades = withSpecs(data.slice(0, TRADES_PAGE), saved.instruments);
  return { trades, capped: data.length > TRADES_PAGE, accounts, selection, timeZone: settingsOrEmpty(saved).timeZone };
});
