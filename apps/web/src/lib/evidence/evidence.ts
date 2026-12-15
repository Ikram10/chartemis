/**
 * The evidence behind a cost figure (N05, docs/design/evidence-drilldown.md): the trades a rule cost
 * or a mistake cost is made of, both sample counts, the baseline, and what else those trades carry.
 *
 * - **Rule cost** = (missed average − kept average) × misses, on R as graded (each grade's stored
 *   snapshot, non-negotiable 3), discretionary grades left out (Q140). Equal to `ruleStats`.
 * - **Mistake cost** = the tagged trades' net R − the clean average × the tagged trades with R; clean =
 *   graded, no tag in the Mistakes category, no rule break, no hard rule missed, with an R (Q154).
 *   Equal to core `tagReport`.
 * - A trade with no R is counted apart, never as 0R (non-negotiable 2).
 * - Overlap is counts only (E3): the other mistakes and missed rules on the same trades, with no R
 *   and no sum, since overlapping estimated costs never add up.
 *
 * Pure: the lab (fixture month) and the live pages share it.
 */
import type { AnalyticsTrade, GradeSnapshot } from "@chartemis/core";
import { SMALL_SAMPLE } from "@/components/sample-size";
import { resultIn, type GradedItem } from "@/lib/grading/figures";
import { tagLabel } from "@/lib/tags/label";

/** What evidence reads of a stored grade: its rules as graded and R as graded. */
export type EvidenceGrade = GradedItem;

/**
 * The ids of the rules a stored grade marked missed, for the `rule_missed=` filter and overlap counts.
 * A discretionary grade gives none: rule costs leave discretionary grades out (Q140), so the filter,
 * the overlap and "Open in Trades" all read the grade's own flag, the same basis as the figure.
 */
export function missedRuleIdsOf(snapshot: Pick<GradeSnapshot, "groups" | "discretionary">): string[] {
  if (snapshot.discretionary) return [];
  return snapshot.groups.flatMap((g) => g.rules.filter((r) => r.result === "missed").map((r) => r.id));
}

/* ------------------------------------------------------------------ URL ------------------------------------------------------------------ */

/** Which figure's evidence is open: a rule by id, or a Mistakes tag by its filter id (`tag=` value). */
export type EvidenceRef = { readonly kind: "rule"; readonly id: string } | { readonly kind: "tag"; readonly id: string };

/** The `evidence=` param: `rule:<id>` or `tag:<tag id>`. */
export const evidenceParam = (ref: EvidenceRef) => `${ref.kind}:${ref.id}`;

export function parseEvidenceParam(value: string | readonly string[] | null | undefined): EvidenceRef | null {
  const v = typeof value === "string" ? value : value?.[0];
  if (!v || v.length > 300) return null;
  const at = v.indexOf(":");
  const kind = v.slice(0, at);
  const id = v.slice(at + 1);
  if (at < 1 || !id) return null;
  return kind === "rule" || kind === "tag" ? { kind, id } : null;
}

/* ---------------------------------------------------------------- Builder ---------------------------------------------------------------- */

export interface EvidenceGroup {
  /** Trades with an R (the figure's sample). */
  readonly withR: number;
  readonly avgR: number | null;
  readonly netR: number;
}

export interface EvidenceRow {
  readonly id: string;
  /** Close day key. */
  readonly day: string;
  readonly symbol: string;
  readonly direction: AnalyticsTrade["direction"];
  /** The R the figure used (as graded for a rule, the trade's for a mistake); null with none. */
  readonly r: number | null;
  readonly score: { readonly passed: number; readonly total: number } | null;
  /** The stored grade's class (✕ rule break, A+ laurel), for the row's grade mark; null when not graded. */
  readonly letter: AnalyticsTrade["letter"] | null;
  readonly ruleBreak: boolean;
  readonly aPlus: boolean;
  readonly discretionary: boolean;
}

export interface EvidenceOverlap {
  readonly kind: "rule" | "mistake";
  readonly id: string;
  readonly label: string;
  /** How many of the listed trades carry it. */
  readonly count: number;
}

export interface Evidence {
  readonly kind: "rule" | "mistake";
  /** The figure itself; null when there's no baseline or no trade with R. */
  readonly costR: number | null;
  /** The trades that missed the rule, or carry the mistake. */
  readonly subject: EvidenceGroup;
  /** Kept trades (rule) or clean graded trades (mistake); null with none. */
  readonly baseline: EvidenceGroup | null;
  /** Subject trades with no R: listed, never counted. */
  readonly noR: number;
  /** The weaker group when either has fewer than 10 trades with R (C01). */
  readonly lowSample: "subject" | "baseline" | null;
  readonly overlap: readonly EvidenceOverlap[];
  /** Every subject trade, newest first. */
  readonly rows: readonly EvidenceRow[];
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const groupOf = (rs: readonly number[]): EvidenceGroup => ({ withR: rs.length, avgR: rs.length ? sum(rs) / rs.length : null, netR: sum(rs) });
const newestFirst = (a: AnalyticsTrade, b: AnalyticsTrade) => b.closedAt.getTime() - a.closedAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

function lowSampleOf(subject: EvidenceGroup, baseline: EvidenceGroup | null): Evidence["lowSample"] {
  const b = baseline?.withR ?? 0;
  if (subject.withR >= SMALL_SAMPLE && b >= SMALL_SAMPLE) return null;
  return subject.withR <= b ? "subject" : "baseline";
}

function rowOf(t: AnalyticsTrade, r: number | null): EvidenceRow {
  return { id: t.id, day: t.day, symbol: t.symbol, direction: t.direction, r, score: t.score ?? null, letter: t.letter ?? null, ruleBreak: t.ruleBreak, aPlus: t.aPlus, discretionary: t.discretionary };
}

/** Each rule's text as last graded, by id (Q-D: a reworded or retired rule keeps its last words). */
function ruleTexts(grades: Iterable<EvidenceGrade>): Map<string, string> {
  const out = new Map<string, { text: string; at: string }>();
  for (const g of grades)
    for (const grp of g.snapshot.groups)
      for (const r of grp.rules) {
        const seen = out.get(r.id);
        if (!seen || g.snapshot.gradedAt >= seen.at) out.set(r.id, { text: r.text, at: g.snapshot.gradedAt });
      }
  return new Map([...out].map(([id, v]) => [id, v.text]));
}

function overlapOf(trades: readonly AnalyticsTrade[], grades: ReadonlyMap<string, EvidenceGrade>, mistakesCategory: string, skip: { readonly rule?: string; readonly mistake?: string }): EvidenceOverlap[] {
  const texts = ruleTexts(trades.flatMap((t) => (grades.has(t.id) ? [grades.get(t.id)!] : [])));
  const counts = new Map<string, EvidenceOverlap>();
  const bump = (kind: EvidenceOverlap["kind"], id: string, label: string) => {
    const key = `${kind}:${id}`;
    const seen = counts.get(key);
    counts.set(key, { kind, id, label, count: (seen?.count ?? 0) + 1 });
  };
  for (const t of trades) {
    for (const v of new Set(t.tags.filter((x) => x.category === mistakesCategory).map((x) => x.value))) if (v !== skip.mistake) bump("mistake", v, tagLabel(v));
    const g = grades.get(t.id);
    if (g) for (const id of new Set(missedRuleIdsOf(g.snapshot))) if (id !== skip.rule) bump("rule", id, texts.get(id) ?? id);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || (a.kind === b.kind ? 0 : a.kind === "mistake" ? -1 : 1) || a.label.localeCompare(b.label));
}

/**
 * A rule cost's evidence over these trades and their stored grades (the trades the figure read: the
 * header's filters and dates, live accounts only). Discretionary grades are left out, as the Models
 * report leaves them out (Q140).
 */
export function ruleEvidence(trades: readonly AnalyticsTrade[], grades: ReadonlyMap<string, EvidenceGrade>, ruleId: string, mistakesCategory: string): Evidence {
  const decided = trades.flatMap((t) => {
    const g = grades.get(t.id);
    if (!g || g.snapshot.discretionary) return [];
    const result = resultIn(g.snapshot, ruleId);
    return result === "met" || result === "missed" ? [{ t, r: g.snapshot.r, result }] : [];
  });
  const missed = decided.filter((d) => d.result === "missed");
  const subject = groupOf(missed.flatMap((d) => (d.r === null ? [] : [d.r])));
  const kept = groupOf(decided.flatMap((d) => (d.result === "met" && d.r !== null ? [d.r] : [])));
  const baseline = kept.withR ? kept : null;
  const costR = baseline && subject.avgR !== null ? (subject.avgR - baseline.avgR!) * subject.withR : null;
  const listed = missed.map((d) => d.t);
  return {
    kind: "rule",
    costR,
    subject,
    baseline,
    noR: missed.length - subject.withR,
    lowSample: lowSampleOf(subject, baseline),
    overlap: overlapOf(listed, grades, mistakesCategory, { rule: ruleId }),
    rows: [...missed].sort((a, b) => newestFirst(a.t, b.t)).map((d) => rowOf(d.t, d.r)),
  };
}

/**
 * A mistake cost's evidence: the trades tagged `value` in the Mistakes category against the clean
 * graded trades among the same trades (core `tagReport`, Q154).
 */
export function mistakeEvidence(trades: readonly AnalyticsTrade[], grades: ReadonlyMap<string, EvidenceGrade>, mistakesCategory: string, value: string): Evidence {
  const mistakesOf = (t: AnalyticsTrade) => t.tags.filter((x) => x.category === mistakesCategory);
  const tagged = trades.filter((t) => mistakesOf(t).some((x) => x.value === value));
  const subject = groupOf(tagged.flatMap((t) => (t.r === null ? [] : [t.r])));
  const clean = groupOf(trades.flatMap((t) => (t.graded && !t.ruleBreak && !t.hardRuleMissed && mistakesOf(t).length === 0 && t.r !== null ? [t.r] : [])));
  const baseline = clean.withR ? clean : null;
  let costR: number | null = null;
  if (baseline && subject.withR) {
    const cost = subject.netR - baseline.avgR! * subject.withR;
    costR = Math.abs(cost) < 1e-9 ? 0 : cost;
  }
  return {
    kind: "mistake",
    costR,
    subject,
    baseline,
    noR: tagged.length - subject.withR,
    lowSample: lowSampleOf(subject, baseline),
    overlap: overlapOf(tagged, grades, mistakesCategory, { mistake: value }),
    rows: [...tagged].sort(newestFirst).map((t) => rowOf(t, t.r)),
  };
}
