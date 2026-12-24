/**
 * Recaps (Phase 5D, design-direction §2.8 "Recaps & Insights"; feature-parity "Recaps"): computed
 * from the trades on read, never by AI. A weekly recap is due on the Monday after a Mon–Fri week
 * with 4 or more trades; a monthly recap once the month has ended (core `dueRecaps`). These are the
 * shapes the list and the recap page draw, shared by the lab (fixture month) and the app.
 */
import { INSIGHTS, insightCounts, isDayKey, type FixFirst, type Insight, type InsightKey, type InsightTone } from "@chartemis/core";
import { ruleStats, type GradedItem } from "@/lib/grading/figures";
import type { RepAmount } from "./figures";

export type RecapKind = "weekly" | "monthly";

/** A recap's id in links: `weekly-2026-11-02`, `monthly-2026-11-01`. */
export const recapId = (kind: RecapKind, from: string) => `${kind}-${from}`;
const ID = /^(weekly|monthly)-(\d{4}-\d{2}-\d{2})$/;
export function parseRecapId(id: string): { readonly kind: RecapKind; readonly from: string } | null {
  const m = ID.exec(id);
  return m && isDayKey(m[2]!) ? { kind: m[1] as RecapKind, from: m[2]! } : null;
}

/** The days a recap covers: a weekly one Monday to Friday (Q165), a monthly one the whole month. Null for an id that isn't one. */
export function recapRange(id: string): { readonly kind: RecapKind; readonly from: string; readonly to: string } | null {
  const p = parseRecapId(id);
  if (!p) return null;
  const end = p.kind === "weekly" ? new Date(`${p.from}T00:00:00Z`) : new Date(Date.UTC(Number(p.from.slice(0, 4)), Number(p.from.slice(5, 7)), 0));
  if (p.kind === "weekly") end.setUTCDate(end.getUTCDate() + 4);
  return { ...p, to: end.toISOString().slice(0, 10) };
}

export interface RepRecapSummary {
  readonly id: string;
  readonly kind: RecapKind;
  /** "Week of 2 Nov", "November 2026". */
  readonly label: string;
  /** The day it was due, as shown ("Mon 9 Nov 2026"); "—" for a sample. */
  readonly created: string;
  /** "2–6 Nov 2026". */
  readonly rangeLabel: string;
  readonly trades: number;
  /** The accounts it covers, as shown. */
  readonly accountLabel: string;
  /** A labelled sample (the lab's unfinished month). */
  readonly sample: boolean;
  readonly viewed: boolean;
  readonly href: string;
}

export interface RepRecapLine {
  readonly name: string;
  readonly trades: number;
  /** Over trades with an R; null with none. */
  readonly winRatePct: number | null;
  readonly avgR: number | null;
}

export interface RepRecapRuleBreak {
  readonly id: string;
  readonly href: string;
  /** "3 Nov · EUR/USD short · SLQ". */
  readonly title: string;
  readonly r: number | null;
  /** The missed hard rule, else the failed sections. */
  readonly reason: string;
}

export interface RepRecap extends RepRecapSummary {
  readonly stats: {
    readonly trades: number;
    readonly net: RepAmount;
    readonly winRatePct: number | null;
    readonly profitFactor: number | null;
    readonly expectancyR: number | null;
    readonly expectancyTrades: number;
  };
  /** Pooled Discipline over the period's graded rule-following trades (Q139, Q140). */
  readonly discipline: { readonly score: number | null; readonly graded: number };
  readonly byModel: readonly RepRecapLine[];
  readonly bySetup: readonly RepRecapLine[];
  readonly ruleBreaks: { readonly trades: readonly RepRecapRuleBreak[]; readonly netR: number | null };
  readonly recurringMistakes: readonly { readonly value: string; readonly trades: number }[];
  readonly fixFirst: FixFirst;
  /** A Mistakes tag's description, for its chip's tooltip. */
  readonly mistakeDescriptions: Readonly<Record<string, string>>;
  /** Where "All recaps" goes. */
  readonly backHref: string;
  /** The period's insights, counted, most frequent first (5E). */
  readonly insights: readonly RepRecapInsight[];
  /** Weekly recaps only: the weekly edge scan (feature-parity "Added from other journals"); null on a monthly recap. */
  readonly edgeScan: RepEdgeScan | null;
}

export interface RepRecapInsight {
  readonly key: InsightKey;
  readonly label: string;
  readonly tone: InsightTone;
  readonly count: number;
  /** The period's trades carrying it (the Trades list, filtered); null in the lab. */
  readonly href: string | null;
}

export interface RepEdgeScanRow {
  readonly id: string;
  /** The rule's text as last graded. */
  readonly text: string;
  /** Its model's name as graded, when the week mixes models; else null. */
  readonly model: string | null;
  readonly applied: number;
  readonly missed: number;
  /** Rule cost in R: (missed average − kept average) × misses; null when nothing kept it. */
  readonly costR: number | null;
}

export interface RepEdgeScan {
  /** Rule-following graded trades in the week (discretionary left out, Q140). */
  readonly graded: number;
  /** Rules missed at least once, costliest first; a rule with no cost (nothing kept it) last. */
  readonly rows: readonly RepEdgeScanRow[];
}

/** The period's insights as the recap lists them. */
export const recapInsights = (insights: readonly Insight[], hrefOf?: (key: InsightKey) => string): RepRecapInsight[] =>
  insightCounts(insights).map(({ key, count }) => ({ key, label: INSIGHTS[key].label, tone: INSIGHTS[key].tone, count, href: hrefOf ? hrefOf(key) : null }));

/**
 * The weekly edge scan: what not following each rule cost over the week's graded trades, from
 * their snapshots (`ruleStats`, rule cost as on Models and rules). Discretionary grades are left out.
 */
export function edgeScan(graded: readonly (GradedItem & { readonly snapshot: { readonly model: { readonly name?: string } } })[]): RepEdgeScan {
  const own = graded.filter((g) => !g.snapshot.discretionary);
  // A rule belongs to one model (its id); name it when the week mixes models, so "Limit order." on two models reads apart.
  const modelOf = new Map<string, string>();
  for (const g of own) for (const x of g.snapshot.groups) for (const r of x.rules) modelOf.set(r.id, g.snapshot.model.name ?? "");
  const mixed = new Set(own.map((g) => g.snapshot.model.id)).size > 1;
  const rows = [...ruleStats(own)]
    .filter(([, f]) => f.missed > 0)
    .map(([id, f]) => ({ id, text: f.lastText, model: mixed ? modelOf.get(id) || null : null, applied: f.applied, missed: f.missed, costR: f.costR }))
    .sort((a, b) => (a.costR ?? Infinity) - (b.costR ?? Infinity) || b.missed - a.missed);
  return { graded: own.length, rows };
}
