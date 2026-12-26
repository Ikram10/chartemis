/**
 * The Reports tools (Phase 5F): What-If, the pivot grid and custom stats, from any set of trades and
 * the tool's own controls in the URL. Pure, shared by the lab (fixture month) and the live pages.
 * Every figure here is in R (net, after costs): What-If's money would be hypothetical, and the pivot
 * and custom stats compare R.
 */
import { matchSequence, pivot, reportStats, whatIf, type AnalyticsTrade, type PivotDimension, type PivotGrid, type PivotMetric, type ReportStats, type SequenceCondition } from "@chartemis/core";
import type { ParamsInput } from "@/lib/analytics/filter-params";
import { pairLabel, rangeLabel } from "@/lib/format";
import { tagLabel } from "@/lib/tags/label";

const toSearch = (input: ParamsInput): URLSearchParams => {
  if (input instanceof URLSearchParams) return input;
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) for (const x of v === undefined ? [] : typeof v === "string" ? [v] : v) out.append(k, x);
  return out;
};
const num = (s: string | null, min: number, max: number) => {
  if (s === null || !/^\d+(\.\d+)?$/.test(s)) return undefined;
  const n = Number(s);
  return n >= min && n <= max ? n : undefined;
};

/** A set's headline figures in R, for the side-by-side tables. */
export interface ToolFigures {
  readonly trades: number;
  readonly withR: number;
  readonly netR: number | null;
  readonly winRatePct: number | null;
  readonly profitFactor: number | null;
  readonly expectancyR: number | null;
  readonly avgWinR: number | null;
  readonly avgLossR: number | null;
  readonly maxConsecutiveLosses: number;
  /** For the empty reasons: "— no wins", "— no losses". */
  readonly wins: number;
  readonly losses: number;
}

export function toolFigures(s: ReportStats): ToolFigures {
  return {
    trades: s.trades,
    withR: s.withR,
    netR: s.withR ? s.net.r : null,
    winRatePct: s.winRatePct,
    profitFactor: s.profitFactor,
    expectancyR: s.expectancyR,
    avgWinR: s.avgWin?.r ?? null,
    avgLossR: s.avgLoss?.r ?? null,
    maxConsecutiveLosses: s.maxConsecutiveLosses,
    wins: s.wins,
    losses: s.losses,
  };
}

/** Both sets' running net R at the end of each day either traded (one chart, one R axis). */
export interface PairPoint {
  readonly label: string;
  readonly real: number;
  readonly hypothetical: number;
}
const dayLabel = (key: string) => {
  const d = new Date(`${key}T00:00:00Z`);
  return `${d.getUTCDate()} ${d.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })}`;
};
const pairCurve = (a: readonly CurvePoint[], b: readonly CurvePoint[]): PairPoint[] => {
  const keys = [...new Set([...a, ...b].map((p) => p.day))].sort();
  const at = (c: readonly CurvePoint[], k: string) => c.filter((p) => p.day <= k).at(-1)?.cumulative ?? 0;
  return [{ label: "Start", real: 0, hypothetical: 0 }, ...keys.map((k) => ({ label: dayLabel(k), real: at(a, k), hypothetical: at(b, k) }))];
};

/** Cumulative net R after each trade with an R, in close order, as the cumulative chart reads it. */
export interface CurvePoint {
  readonly day: string;
  readonly r: number;
  readonly cumulative: number;
}
const curveOf = (trades: readonly AnalyticsTrade[]): CurvePoint[] => {
  let cum = 0;
  return trades.flatMap((t) => {
    if (t.r === null) return [];
    cum += t.r;
    return [{ day: t.day, r: t.r, cumulative: cum }];
  });
};

/* --------------------------------------------------------------------- What-If --------------------------------------------------------------------- */

export interface WhatIfControls {
  readonly targetR: number | null;
  /** Model ids skipped; "~none" = no model. */
  readonly skip: readonly string[];
  readonly skipDiscretionary: boolean;
  readonly cutoff: string | null;
}

export interface WhatIfView {
  readonly controls: WhatIfControls;
  readonly models: readonly { readonly id: string; readonly name: string }[];
  readonly real: ToolFigures;
  readonly hypothetical: ToolFigures;
  readonly curve: readonly PairPoint[];
  readonly changed: { readonly capped: number; readonly raised: number };
  /** Under a target: trades that closed exactly at it (nothing to change). */
  readonly atTarget: number;
  readonly leftOut: { readonly model: number; readonly cutoff: number };
  readonly unchanged: { readonly noEvidence: number; readonly noR: number };
  /** No control is set: the two sides are the same. */
  readonly idle: boolean;
}

const NONE = "~none";

export function whatIfControls(input: ParamsInput): WhatIfControls {
  const p = toSearch(input);
  const cutoff = p.get("cutoff");
  return {
    targetR: num(p.get("target"), 0.1, 100) ?? null,
    skip: [...new Set(p.getAll("skip"))].slice(0, 50),
    skipDiscretionary: p.get("disc_skip") === "yes",
    cutoff: cutoff && /^([01]\d|2[0-3]):[0-5]\d$/.test(cutoff) ? cutoff : null,
  };
}

export function whatIfView<T extends AnalyticsTrade>(
  trades: readonly T[],
  params: ParamsInput,
  opts: { readonly models: readonly { readonly id: string; readonly name: string }[]; readonly mfeR?: (t: T) => number | null; readonly exitR?: (t: T) => number | null; readonly breakevenR: number },
): WhatIfView {
  const parsed = whatIfControls(params);
  // Only your own models (and "no model") can be left out; anything else in the URL is dropped.
  const known = new Set([...opts.models.map((m) => m.id), NONE]);
  const c = { ...parsed, skip: parsed.skip.filter((s) => known.has(s)) };
  const w = whatIf(
    trades,
    {
      ...(c.targetR !== null ? { targetR: c.targetR } : {}),
      skipModels: c.skip.map((s) => (s === NONE ? null : s)),
      skipDiscretionary: c.skipDiscretionary,
      ...(c.cutoff ? { cutoff: c.cutoff } : {}),
    },
    { ...(opts.mfeR ? { mfeR: opts.mfeR } : {}), ...(opts.exitR ? { exitR: opts.exitR } : {}), breakevenR: opts.breakevenR },
  );
  return {
    controls: c,
    models: opts.models,
    real: toolFigures(w.real),
    hypothetical: toolFigures(w.hypothetical),
    curve: pairCurve(curveOf(trades), curveOf(w.trades)),
    changed: w.changed,
    atTarget: w.atTarget,
    leftOut: w.leftOut,
    unchanged: w.unchanged,
    idle: c.targetR === null && !c.skip.length && !c.skipDiscretionary && !c.cutoff,
  };
}

/* ---------------------------------------------------------------------- Pivot ---------------------------------------------------------------------- */

export interface DimensionOption {
  readonly id: string;
  readonly label: string;
}

export const PIVOT_METRICS: readonly { readonly id: PivotMetric; readonly label: string }[] = [
  { id: "netR", label: "Net R" },
  { id: "trades", label: "Trades" },
  { id: "winRate", label: "Win rate" },
  { id: "expectancy", label: "Expectancy (R)" },
  { id: "profitFactor", label: "Profit factor" },
];

/** The dimensions on offer: the fixed ones, then one per tag category of yours. */
export function pivotDimensions(categories: readonly { readonly id: string; readonly label: string }[]): DimensionOption[] {
  return [
    { id: "symbol", label: "Symbol" },
    { id: "side", label: "Side" },
    { id: "model", label: "Model" },
    { id: "session", label: "Session" },
    { id: "window", label: "Execution window" },
    { id: "weekday", label: "Weekday opened" },
    { id: "hour", label: "Hour opened" },
    { id: "result", label: "Result" },
    ...categories.map((c) => ({ id: `tag:${c.id}`, label: c.label })),
  ];
}

const dimensionOf = (id: string): PivotDimension => (id.startsWith("tag:") ? { kind: "tag", category: id.slice(4) } : { kind: id as Exclude<PivotDimension["kind"], "tag"> });

export interface PivotView {
  readonly dimensions: readonly DimensionOption[];
  readonly metrics: typeof PIVOT_METRICS;
  readonly rows: string;
  readonly cols: string;
  readonly metric: PivotMetric;
  readonly grid: PivotGrid;
}

export function pivotView(
  trades: readonly AnalyticsTrade[],
  params: ParamsInput,
  opts: { readonly categories: readonly { readonly id: string; readonly label: string }[]; readonly modelName: (id: string | null) => string; readonly breakevenR: number },
): PivotView {
  const p = toSearch(params);
  const dimensions = pivotDimensions(opts.categories);
  const pick = (name: string, fallback: string) => {
    const v = p.get(name);
    return v && dimensions.some((d) => d.id === v) ? v : fallback;
  };
  const rows = pick("rows", "model");
  const cols = pick("cols", rows === "weekday" ? "symbol" : "weekday");
  const m = p.get("metric");
  const metric = PIVOT_METRICS.find((x) => x.id === m)?.id ?? "netR";
  const grid = pivot(trades, dimensionOf(rows), dimensionOf(cols), metric, { modelName: opts.modelName, breakevenR: opts.breakevenR });
  const named = (id: string, keys: readonly string[]) => (id === "symbol" ? keys.map(pairLabel) : id === "model" ? keys : keys.map((k) => rangeLabel(tagLabel(k))));
  return { dimensions, metrics: PIVOT_METRICS, rows, cols, metric, grid: { ...grid, rows: named(rows, grid.rows), cols: named(cols, grid.cols) } };
}

/* ------------------------------------------------------------------ Custom stats ------------------------------------------------------------------ */

export const CONDITIONS: readonly { readonly id: SequenceCondition["kind"]; readonly label: string; readonly n?: { readonly label: string; readonly min: number; readonly max: number; readonly default: number } }[] = [
  { id: "after-losses", label: "After consecutive losses", n: { label: "Losses in a row", min: 1, max: 10, default: 2 } },
  { id: "after-wins", label: "After consecutive wins", n: { label: "Wins in a row", min: 1, max: 10, default: 2 } },
  { id: "after-loss-same-day", label: "Later the same day as a loss" },
  { id: "nth-of-day", label: "Trade N of the day or later", n: { label: "From trade", min: 2, max: 20, default: 2 } },
  { id: "after-rule-break", label: "Right after a rule break" },
];

export interface CustomStatsView {
  readonly condition: SequenceCondition;
  readonly matching: ToolFigures;
  readonly rest: ToolFigures;
  /** The matching trades, newest first, for the list. */
  readonly trades: readonly { readonly id: string; readonly href: string; readonly day: string; readonly symbol: string; readonly direction: "long" | "short"; readonly r: number | null }[];
}

export function customCondition(params: ParamsInput): SequenceCondition {
  const p = toSearch(params);
  const def = CONDITIONS.find((c) => c.id === p.get("cond")) ?? CONDITIONS[0]!;
  if (!def.n) return { kind: def.id } as SequenceCondition;
  const n = Math.round(num(p.get("n"), def.n.min, def.n.max) ?? def.n.default);
  return { kind: def.id, n } as SequenceCondition;
}

export function customStatsView<T extends AnalyticsTrade & { readonly accountId: string }>(trades: readonly T[], params: ParamsInput, breakevenR: number, tradeHref: (t: T) => string): CustomStatsView {
  const condition = customCondition(params);
  const { matching, rest } = matchSequence(trades, condition, breakevenR);
  return {
    condition,
    matching: toolFigures(reportStats(matching, breakevenR)),
    rest: toolFigures(reportStats(rest, breakevenR)),
    trades: [...matching].reverse().map((t) => ({ id: t.id, href: tradeHref(t), day: t.day, symbol: t.symbol, direction: t.direction, r: t.r })),
  };
}
