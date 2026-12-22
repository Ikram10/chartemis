import "server-only";
import { EXIT_REASONS, excursionInR, instrumentSpec, isOverRiskCap, letterGrade, wallTime, type LetterGrade, type AnalyticsTrade, type ExitReason, type GradeSnapshot, type SizeUnit, type StepName } from "@chartemis/core";
import { cache } from "react";
import { loadAccounts, loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { backtestTypeIds } from "@/lib/accounts/selection";
import type { AccountForm } from "@/lib/accounts/model";
import { loadForUser } from "@/lib/auth/user";
import { loadLibrary } from "@/lib/models/data";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import type { GradedItem } from "@/lib/grading/figures";
import { tagIndexOf, type FilterSources } from "./filter-params";
import { missedRuleIdsOf } from "@/lib/evidence/evidence";
import { inScope, LIVE_SCOPE, scopeAccounts, scopeFromKey, scopeKey, type DatasetScope } from "./dataset-scope";
export { JOURNAL_SCOPE, LIVE_SCOPE, type DatasetScope } from "./dataset-scope";

/**
 * The analytics dataset (Phase 5A, docs/phases/phase-5.md "Approach"): one read per request of the
 * closed live trades on the selected accounts, with what reports group and filter by (model,
 * session, window, tags, the stored grade). Reads only, after the sign-in check, scoped by RLS.
 *
 * - Backtest accounts are left out (Q125, as Q145 does for Today and Progress), unless the scope is
 *   backtest (Phase 6C): then only your backtest accounts are read, whatever the header selects, and
 *   optionally one session. The two scopes never share a read (`./dataset-scope`).
 * - Missed and sample trades never reach a figure (feature-parity decision 4).
 * - Day keys are in the user's zone; a trade belongs to the day it closed (Q126 open).
 * - At most `MAX_TRADES` trades, newest kept; past that `capped` is set and the pages say so.
 */

export const MAX_TRADES = 20_000;
const PAGE = 1000;

export interface LiveTrade extends AnalyticsTrade {
  readonly accountId: string;
  /** How the last exit happened (0032, typed trades only); null when not recorded. */
  readonly exitReason?: ExitReason | null;
  /** Typed MAE and MFE in stop distances from entry (core `excursionInR`); null without both or a stop (audit P0-7). */
  readonly excursionR?: { readonly mae: number; readonly mfe: number } | null;
  /** The instrument's price step and size unit (V1.2 P2-a), so pips and sizes are never added across them; pips and lots when unknown. */
  readonly stepName?: StepName;
  readonly sizeUnit?: SizeUnit;
}

export interface Dataset {
  readonly trades: readonly LiveTrade[];
  /** The accounts the trades come from: the selection less backtest accounts (Q125), or every backtest account (backtest scope). */
  readonly accounts: readonly AccountForm[];
  readonly timeZone: string;
  /** More than `MAX_TRADES` closed trades: the oldest were left out. */
  readonly capped: boolean;
  /** What the Filters panel offers, from your own data. */
  readonly sources: FilterSources;
  readonly tagIndex: ReadonlyMap<string, { readonly category: string; readonly value: string }>;
  /**
   * Every tag a past trade can carry, archived ones too, by id (N05: a historical Mistake's cost opens
   * its evidence). The filter picker keeps using `tagIndex`, which leaves archived tags out.
   */
  readonly historicalTags?: ReadonlyMap<string, { readonly category: string; readonly value: string }>;
  /**
   * Each graded trade's sections and rules as graded, R as graded and the grade time, for Discipline
   * (Q139, Q140) and the Models report's rule figures: from its stored snapshot only (non-negotiable 3).
   */
  readonly grades: ReadonlyMap<string, GradedItem>;
  /** Grades whose snapshot couldn't be read: left out of Discipline, and counted so the page says so. */
  readonly unreadableGrades: number;
  /**
   * Each graded trade's risk as graded: its planned risk % and the cap in force, from its snapshot
   * (Q120, Q121), for the Risk report. Null fields when the grade couldn't check it.
   */
  readonly riskChecks: ReadonlyMap<string, GradeCheck>;
  /** The emotion tagged when the trade was graded (one per trade, master-plan §1). */
  readonly emotions: ReadonlyMap<string, string>;
}

/** A grade's risk and score as graded (Q120, Q121), from its snapshot; null fields when unreadable. */
export interface GradeCheck {
  readonly riskPct: number | null;
  readonly capPct: number | null;
  /** Sections (or rules) passed and decided, and the model's pass mark (a fraction) as graded. */
  readonly score: { readonly passed: number; readonly total: number } | null;
  readonly passMark: number | null;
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

/** Chunks read at once: bounded, so 20,000 trades never fan out to hundreds of requests (server-code-reviewer, 29 Nov). */
const PARALLEL = 8;

/** Every row for these trade ids, chunk by chunk, `PARALLEL` at a time; throws on a failed read. */
export async function byTradeIds<T>(ids: readonly string[], page: (ids: string[]) => Page<T>): Promise<T[]> {
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const out: T[] = [];
  for (let i = 0; i < chunks.length; i += PARALLEL) {
    const parts = await Promise.all(
      chunks.slice(i, i + PARALLEL).map(async (chunk) => {
        // A chunk of 100 trades has at most a few thousand rows: a cap here would be a bug, so it throws.
        const { rows, capped } = await pages(page(chunk), CHUNK * 100);
        if (capped) throw new Error("Could not read your trades");
        return rows;
      }),
    );
    for (const p of parts) out.push(...p);
  }
  return out;
}

/** A stored snapshot's groups (schema 1): did any hard rule read "missed"? Anything unreadable is no. */
function hardMissed(groups: unknown): boolean {
  if (!Array.isArray(groups)) return false;
  return groups.some((g) => Array.isArray((g as { rules?: unknown })?.rules) && (g as { rules: unknown[] }).rules.some((r) => (r as { kind?: unknown; result?: unknown })?.kind === "hard" && (r as { result?: unknown }).result === "missed"));
}

const RULE_KINDS = ["check", "hard", "info"];
const RESULTS = ["met", "missed", "na", "undecided"];

/**
 * A stored snapshot's groups (schema 1) as Discipline and rule figures read them: each group's id,
 * title, whether it is a graded section, and each rule's id, text, kind and result. Null when any of
 * it is missing, so an unreadable grade is left out rather than read wrong (non-negotiable 3).
 */
function sectionsOf(groups: unknown): GradeSnapshot["groups"] | null {
  if (!Array.isArray(groups)) return null;
  for (const g of groups as unknown[]) {
    const x = g as { id?: unknown; title?: unknown; graded?: unknown; rules?: unknown };
    if (typeof x?.id !== "string" || typeof x.title !== "string" || typeof x.graded !== "boolean" || !Array.isArray(x.rules)) return null;
    for (const r of x.rules as unknown[]) {
      const y = r as { id?: unknown; text?: unknown; kind?: unknown; result?: unknown };
      if (typeof y?.id !== "string" || typeof y.text !== "string" || !RULE_KINDS.includes(y.kind as string) || !RESULTS.includes(y.result as string)) return null;
    }
  }
  // Checked above for every field read (`sectionIn`, `ruleStats`, the Models report, the radar's titles).
  return groups as GradeSnapshot["groups"];
}

/** The rules a stored grade missed; none for a discretionary grade (Q140) or an unreadable one. */
const missedOf = (g: GradedItem | undefined): string[] => (g ? missedRuleIdsOf(g.snapshot) : []);

/**
 * The rules your grades missed at least once (N05, the filter's "Rule missed"), labelled "Model · rule"
 * with the rule's text as last graded (Q-D). Grades are read newest last, so the newest text wins.
 */
export function missedRulesOf(grades: ReadonlyMap<string, GradedItem>, modelName: (id: string) => string): { id: string; label: string }[] {
  const seen = new Map<string, { label: string; at: string }>();
  for (const g of grades.values()) {
    if (g.snapshot.discretionary) continue;
    for (const grp of g.snapshot.groups)
      for (const r of grp.rules) {
        if (r.result !== "missed") continue;
        const prev = seen.get(r.id);
        if (!prev || prev.at <= g.snapshot.gradedAt) seen.set(r.id, { label: `${modelName(g.snapshot.model.id)} · ${r.text}`, at: g.snapshot.gradedAt });
      }
  }
  return [...seen].map(([id, { label }]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label));
}

/** R as graded: a finite number or null (no R); anything else is unreadable. */
const gradedR = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) ? v : undefined);

const dayIn = (instant: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);

async function read(pathname: string, scope: DatasetScope): Promise<Dataset> {
  const [{ selection }, all, types, saved, library] = await Promise.all([loadSelection(), loadAccounts(), loadAccountTypes(), loadTradingSettings(pathname), loadLibrary(pathname)]);
  const backtest = backtestTypeIds(types);
  const accounts = scopeAccounts(selection.accounts, all, backtest, scope);
  const timeZone = saved.settings?.timeZone ?? "UTC";
  const tagCategories = library.library
    .filter((c) => !c.archived || (scope.kind === "journal" && c.kind === "mistakes"))
    .map((c) => ({
      id: c.id, label: c.label,
      // A saved grade can still carry an archived mistake. Its drill-down needs the original id.
      tags: c.tags.filter((t) => !t.archived || (scope.kind === "journal" && c.kind === "mistakes")).map((t) => ({ id: t.id, value: t.value })),
    }));
  // Every tag, archived ones too: a past trade keeps the tags it was given.
  const tagOf = new Map(library.library.flatMap((c) => c.tags.map((t) => [t.id, { category: c.id, value: t.value }] as const)));
  const base = {
    accounts,
    timeZone,
    tagIndex: tagIndexOf({ tagCategories }),
    historicalTags: tagOf,
  };
  const models = library.entries.filter((e) => !e.model.archived).map((e) => ({ id: e.model.id, name: e.model.name }));
  const names = new Map(library.entries.map((e) => [e.model.id, e.model.name] as const));
  const modelName = (id: string) => names.get(id) ?? "Deleted model";
  const settingsSources = {
    sessions: saved.settings?.sessions.map((s) => s.label) ?? [],
    windows: saved.settings?.executionWindows.map((w) => w.label) ?? [],
  };
  const ids = accounts.map((a) => a.id);
  if (!ids.length) return { ...base, trades: [], capped: false, grades: new Map(), unreadableGrades: 0, riskChecks: new Map(), emotions: new Map(), sources: { symbols: [], models, tagCategories, ...settingsSources } };

  const supabase = await createClient();
  // Newest first, so a cap keeps the recent trades; put back in close order below.
  const trades = await pages(
    (f, t) => {
      const q = supabase
        .from("trades")
        .select("id, account_id, backtest_session_id, instrument_id, symbol, opened_at, closed_at, net, gross, commission, swap, r, risk, lots, pips, direction, planned_r, model_id, discretionary, session, window, exit_reason, entry, stop, stop_source, mae, mfe, r_status")
        .in("account_id", ids);
      return (scope.kind === "backtest" && scope.session ? q.eq("backtest_session_id", scope.session) : q)
        .is("archived_at", null)
        .eq("trade_type", "live")
        .not("closed_at", "is", null)
        .not("net", "is", null)
        .order("closed_at", { ascending: false })
        .order("id")
        .range(f, t);
    },
    MAX_TRADES,
  );
  // The query already scopes the rows; this keeps a live dataset free of backtest trades (and the
  // reverse) whatever the query, as the separation test checks (`./dataset-scope`).
  const scopeIds = new Set(ids);
  const rows = trades.rows.filter((t) => inScope(t, scopeIds, scope));
  const tradeIds = rows.map((t) => t.id);
  // Only the loaded trades' grades and tags (server-code-reviewer, 29 Nov). Of a grade's snapshot only
  // the rule groups and R as graded are read (non-negotiable 3).
  const [reviews, tagRows] = await Promise.all([
    byTradeIds(tradeIds, (chunk) => (f, t) => supabase.from("trade_reviews").select("trade_id, verdict, a_plus, discretionary, model_id, graded_at, emotion, execution_stars, schema:snapshot->schema, groups:snapshot->groups, r:snapshot->r, risk_pct:snapshot->riskPct, risk_cap:snapshot->riskCapPct, score:snapshot->score, pass_mark:snapshot->model->passMark").in("trade_id", chunk).order("trade_id").range(f, t)),
    byTradeIds(tradeIds, (chunk) => (f, t) => supabase.from("trade_tags").select("trade_id, tag_id").in("trade_id", chunk).order("trade_id").order("tag_id").range(f, t)),
  ]);
  const reviewOf = new Map(reviews.map((r) => [r.trade_id, r]));
  const tagsOf = new Map<string, { category: string; value: string }[]>();
  for (const row of tagRows) {
    const tag = tagOf.get(row.tag_id);
    if (tag) tagsOf.set(row.trade_id, [...(tagsOf.get(row.trade_id) ?? []), tag]);
  }
  const grades = new Map<string, GradedItem>();
  const riskChecks = new Map<string, GradeCheck>();
  const emotions = new Map<string, string>();
  let unreadableGrades = 0;
  for (const g of reviews) {
    const groups = g.schema === 1 ? sectionsOf(g.groups) : null;
    const r = gradedR(g.r);
    if (!groups || r === undefined || typeof g.graded_at !== "string") {
      unreadableGrades++;
      continue;
    }
    // A discretionary grade may name no model (Q101); it is left out of the score but counted apart.
    grades.set(g.trade_id, { snapshot: { discretionary: g.discretionary, model: { id: g.model_id ?? "" }, groups, r, gradedAt: g.graded_at } });
  }
  const breakevenOf = new Map(accounts.map((a) => [a.id, a.breakevenR]));
  // Archived instruments are still read, so a past trade keeps its step and unit.
  const specOf = new Map(saved.instruments.map((i) => [i.id, instrumentSpec(i)]));
  const out: LiveTrade[] = rows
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
        stepName: specOf.get(t.instrument_id)?.stepName ?? "pip",
        sizeUnit: specOf.get(t.instrument_id)?.unit ?? "lot",
        exitReason: (EXIT_REASONS as readonly (string | null)[]).includes(t.exit_reason) ? (t.exit_reason as ExitReason) : null,
        excursionR:
          t.r !== null && t.stop !== null && t.mae !== null && t.mfe !== null && t.entry !== null
            ? excursionInR({ direction: t.direction === "short" ? "short" : "long", entry: t.entry, stop: t.stop, mae: t.mae, mfe: t.mfe })
            : null,
        tags: tagsOf.get(t.id) ?? [],
        // An unreadable snapshot can't show a hard miss, so it never counts as a clean graded trade (Q154).
        graded: review !== undefined && review.schema === 1 && sectionsOf(review.groups) !== null,
        ruleBreak: review?.verdict === "rule-break",
        // Only a schema 1 snapshot is read (as `snapshotFrom`, non-negotiable 3).
        hardRuleMissed: review && review.schema === 1 ? hardMissed(review.groups) : false,
        aPlus: review?.a_plus ?? false,
        // Q80: a trade with no usable R withholds A+, as the trade table reads it (a typed MAE/MFE that breaks Q6 is refused on save, Q128).
        letter: letterOfReview(review, t.r === null || t.r_status !== "ok"),
        score: scoreOfReview(review),
        executionStars: review?.execution_stars ?? null,
        // N05 (`rule_missed=`, evidence): the rules a readable, rule-following grade missed, as rule costs read them.
        missedRuleIds: missedOf(grades.get(t.id)),
        stopConfirmed: t.stop === null || !t.stop_source ? null : t.stop_source !== "inferred",
      };
    });
  // Risk as graded, from a schema 1 snapshot only; anything but a finite number reads as unknown.
  const pctOf = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  for (const g of reviews) {
    if (g.schema === 1) {
      const sc = g.score as { passed?: unknown; total?: unknown } | null;
      const score = sc && typeof sc === "object" && Number.isInteger(sc.passed) && Number.isInteger(sc.total) ? { passed: sc.passed as number, total: sc.total as number } : null;
      riskChecks.set(g.trade_id, { riskPct: pctOf(g.risk_pct), capPct: pctOf(g.risk_cap), score, passMark: pctOf(g.pass_mark) });
    }
    if (typeof g.emotion === "string") emotions.set(g.trade_id, g.emotion);
  }
  return {
    ...base,
    trades: out,
    capped: trades.capped,
    grades,
    unreadableGrades,
    riskChecks,
    emotions,
    sources: { symbols: [...new Set(out.map((t) => t.symbol))].sort(), models, tagCategories, ...settingsSources, rules: missedRulesOf(grades, modelName) },
  };
}

const cachedDataset = cache(async (pathname: string, key: string): Promise<Dataset> => (await loadForUser(pathname, () => read(pathname, scopeFromKey(key)))).data);

/** The dataset for this request and scope (one read, however many parts of the page use it); live by default. */
export const loadDataset = (pathname: string, scope: DatasetScope = LIVE_SCOPE): Promise<Dataset> => cachedDataset(pathname, scopeKey(scope));

/** A stored grade's score (sections or rules kept of those that applied), or null when it can't be read. */
function scoreOfReview(review: { schema: unknown; score: unknown } | undefined): { passed: number; total: number } | null {
  if (!review || review.schema !== 1) return null;
  const sc = review.score as { passed?: unknown; total?: unknown } | null;
  return sc && typeof sc === "object" && Number.isInteger(sc.passed) && Number.isInteger(sc.total) ? { passed: sc.passed as number, total: sc.total as number } : null;
}

/**
 * A stored grade's letter (A+, A, B, ✕; Ikram 10 Dec 2026) from the review row's saved verdict, A+,
 * score, pass mark, hard misses and risk, as `letterOfSnapshot` reads a whole snapshot. Null when
 * the snapshot can't be read (only schema 1).
 */
function letterOfReview(
  review: { verdict: string; a_plus: boolean; schema: unknown; groups: unknown; score: unknown; pass_mark: unknown; risk_pct: unknown; risk_cap: unknown } | undefined,
  dataFlag = false,
): LetterGrade | null {
  if (!review || review.schema !== 1) return null;
  if (review.verdict !== "ok" && review.verdict !== "rule-break" && review.verdict !== "discretionary") return null;
  const sc = review.score as { passed?: unknown; total?: unknown } | null;
  if (!sc || typeof sc !== "object" || !Number.isInteger(sc.passed) || !Number.isInteger(sc.total)) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return letterGrade({
    verdict: review.verdict,
    aPlus: review.a_plus && !dataFlag,
    passed: sc.passed as number,
    total: sc.total as number,
    passMark: num(review.pass_mark),
    hardMiss: hardMissed(review.groups),
    overRiskCap: isOverRiskCap(num(review.risk_pct), num(review.risk_cap)),
  });
}
