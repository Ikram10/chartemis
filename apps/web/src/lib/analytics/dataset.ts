import "server-only";
import { wallTime, type AnalyticsTrade } from "@chartemis/core";
import { cache } from "react";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import type { AccountForm } from "@/lib/accounts/model";
import { loadForUser } from "@/lib/auth/user";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { tagIndexOf, type FilterSources } from "./filter-params";

/**
 * The analytics dataset (Phase 5A, docs/phases/phase-5.md "Approach"): one read per request of the
 * closed live trades on the selected accounts, with what reports group and filter by (model,
 * session, window, tags, the stored grade). Reads only, after the sign-in check, scoped by RLS.
 *
 * - Backtest accounts are left out (Q125, as Q145 does for Today and Progress).
 * - Missed and sample trades never reach a figure (feature-parity decision 4).
 * - Day keys are in the user's zone; a trade belongs to the day it closed (Q126 open).
 * - At most `MAX_TRADES` trades, newest kept; past that `capped` is set and the pages say so.
 */

export const MAX_TRADES = 20_000;
const PAGE = 1000;

export interface LiveTrade extends AnalyticsTrade {
  readonly accountId: string;
}

export interface Dataset {
  readonly trades: readonly LiveTrade[];
  /** The accounts the trades come from: the selection, less backtest accounts (Q125). */
  readonly accounts: readonly AccountForm[];
  readonly timeZone: string;
  /** More than `MAX_TRADES` closed trades: the oldest were left out. */
  readonly capped: boolean;
  /** What the Filters panel offers, from your own data. */
  readonly sources: FilterSources;
  readonly tagIndex: ReadonlyMap<string, { readonly category: string; readonly value: string }>;
}

type Page<T> = (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>;

/**
 * Rows page by page, up to `max` plus one probe row (so exactly `max` rows is not "capped"); throws
 * on a failed read, never a partial set presented as whole.
 */
async function pages<T>(page: Page<T>, max: number): Promise<{ rows: T[]; capped: boolean }> {
  const rows: T[] = [];
  for (let from = 0; from <= max; from += PAGE) {
    const to = Math.min(from + PAGE, max + 1) - 1;
    const { data, error } = await page(from, to);
    if (error || !data) throw new Error("Could not read your trades");
    rows.push(...data);
    if (data.length < to - from + 1) break;
  }
  return rows.length > max ? { rows: rows.slice(0, max), capped: true } : { rows, capped: false };
}

/** Ids per request: 100 uuids keep the query string near 4 KB (as `lib/grading/reviews`). */
const CHUNK = 100;

/** Every row for these trade ids, chunk by chunk in parallel; throws on a failed read. */
async function byTradeIds<T>(ids: readonly string[], page: (ids: string[]) => Page<T>): Promise<T[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const parts = await Promise.all(
    chunks.map(async (chunk) => {
      // A chunk of 100 trades has at most a few thousand tag rows: a cap here would be a bug, so it throws.
      const { rows, capped } = await pages(page(chunk), CHUNK * 100);
      if (capped) throw new Error("Could not read your trades");
      return rows;
    }),
  );
  return parts.flat();
}

/** A stored snapshot's groups (schema 1): did any hard rule read "missed"? Anything unreadable is no. */
function hardMissed(groups: unknown): boolean {
  if (!Array.isArray(groups)) return false;
  return groups.some((g) => Array.isArray((g as { rules?: unknown })?.rules) && (g as { rules: unknown[] }).rules.some((r) => (r as { kind?: unknown; result?: unknown })?.kind === "hard" && (r as { result?: unknown }).result === "missed"));
}

const dayIn = (instant: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);

async function read(pathname: string): Promise<Dataset> {
  const [{ selection }, types, saved, library] = await Promise.all([loadSelection(), loadAccountTypes(), loadTradingSettings(pathname), loadLibrary(pathname)]);
  const backtest = new Set(types.filter((t) => t.isBacktest || t.category === "backtest").map((t) => t.id));
  const accounts = selection.accounts.filter((a) => !backtest.has(a.typeId));
  const timeZone = saved.settings?.timeZone ?? "UTC";
  const tagCategories = library.library
    .filter((c) => !c.archived)
    .map((c) => ({ id: c.id, label: c.label, tags: c.tags.filter((t) => !t.archived).map((t) => ({ id: t.id, value: t.value })) }));
  // Every tag, archived ones too: a past trade keeps the tags it was given.
  const tagOf = new Map(library.library.flatMap((c) => c.tags.map((t) => [t.id, { category: c.id, value: t.value }] as const)));
  const base = {
    accounts,
    timeZone,
    tagIndex: tagIndexOf({ tagCategories }),
  };
  const models = library.entries.filter((e) => !e.model.archived).map((e) => ({ id: e.model.id, name: e.model.name }));
  const settingsSources = {
    sessions: saved.settings?.sessions.map((s) => s.label) ?? [],
    windows: saved.settings?.executionWindows.map((w) => w.label) ?? [],
  };
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return { ...base, trades: [], capped: false, sources: { symbols: [], models, tagCategories, ...settingsSources } };

  const supabase = await createClient();
  // Newest first, so a cap keeps the recent trades; put back in close order below.
  const trades = await pages(
    (f, t) =>
      supabase
        .from("trades")
        .select("id, account_id, symbol, opened_at, closed_at, net, gross, commission, swap, r, risk, lots, pips, direction, planned_r, model_id, discretionary, session, window")
        .in("account_id", ids)
        .is("archived_at", null)
        .eq("trade_type", "live")
        .not("closed_at", "is", null)
        .not("net", "is", null)
        .order("closed_at", { ascending: false })
        .order("id")
        .range(f, t),
    MAX_TRADES,
  );
  const tradeIds = trades.rows.map((t) => t.id);
  // Only the loaded trades' grades and tags (server-code-reviewer, 29 Nov). Of a grade's snapshot only
  // the rule groups are read, for "hard rule missed" as graded (non-negotiable 3).
  const [reviews, tagRows] = await Promise.all([
    byTradeIds(tradeIds, (chunk) => (f, t) => supabase.from("trade_reviews").select("trade_id, verdict, a_plus, schema:snapshot->schema, groups:snapshot->groups").in("trade_id", chunk).order("trade_id").range(f, t)),
    byTradeIds(tradeIds, (chunk) => (f, t) => supabase.from("trade_tags").select("trade_id, tag_id").in("trade_id", chunk).order("trade_id").order("tag_id").range(f, t)),
  ]);
  const reviewOf = new Map(reviews.map((r) => [r.trade_id, r]));
  const tagsOf = new Map<string, { category: string; value: string }[]>();
  for (const row of tagRows) {
    const tag = tagOf.get(row.tag_id);
    if (tag) tagsOf.set(row.trade_id, [...(tagsOf.get(row.trade_id) ?? []), tag]);
  }
  const breakevenOf = new Map(accounts.map((a) => [a.id, a.breakevenR]));
  const out: LiveTrade[] = trades.rows
    .slice()
    .reverse()
    .map((t) => {
      const openedAt = new Date(t.opened_at);
      const closedAt = new Date(t.closed_at!);
      const open = wallTime(openedAt, timeZone);
      const review = reviewOf.get(t.id);
      return {
        id: t.id,
        accountId: t.account_id,
        r: t.r,
        risk: t.risk,
        net: t.net ?? 0,
        gross: t.gross ?? 0,
        commission: t.commission,
        swap: t.swap,
        lots: t.lots ?? 0,
        pips: t.pips ?? 0,
        direction: t.direction === "short" ? ("short" as const) : ("long" as const),
        openedAt,
        closedAt,
        plannedR: t.planned_r,
        breakevenR: breakevenOf.get(t.account_id),
        symbol: t.symbol,
        day: dayIn(closedAt, timeZone),
        opened: { day: dayIn(openedAt, timeZone), weekday: (open.weekday + 6) % 7, hour: open.hour, minute: open.minute },
        model: t.model_id,
        discretionary: t.discretionary,
        session: t.session,
        window: t.window,
        tags: tagsOf.get(t.id) ?? [],
        graded: review !== undefined,
        ruleBreak: review?.verdict === "rule-break",
        // Only a schema 1 snapshot is read (as `snapshotFrom`, non-negotiable 3).
        hardRuleMissed: review && review.schema === 1 ? hardMissed(review.groups) : false,
        aPlus: review?.a_plus ?? false,
      };
    });
  return {
    ...base,
    trades: out,
    capped: trades.capped,
    sources: { symbols: [...new Set(out.map((t) => t.symbol))].sort(), models, tagCategories, ...settingsSources },
  };
}

/** The dataset for this request (one read, however many parts of the page use it). */
export const loadDataset = cache(async (pathname: string): Promise<Dataset> => (await loadForUser(pathname, () => read(pathname))).data);
