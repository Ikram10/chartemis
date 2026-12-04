/**
 * Backtest cohorts, sequence curves and adherence drift (Phase 6, `docs/phases/phase-6.md`).
 *
 * Everything here reads stored grade snapshots only (non-negotiable 3) and nullable R: a trade with
 * no R is left out of every R figure and counted beside it, never read as 0R (non-negotiable 2).
 *
 * Discretionary grades (Q186, Ikram, 2 Dec 2026) never join a cohort or the drift: `cohorts` lists
 * them apart, so a page can show them in their own "Discretionary" bucket. Callers' duty: leave out
 * missed and sample trades, and discretionary trades before `sequenceCurve`. Hash the full stored snapshot (with its pass mark and applies-to), never a rebuilt one.
 * Grade times are compared as instants, so "…Z" and "+00:00" strings mix safely.
 */

import type { GradeSnapshot } from "../models/snapshot";
import { ruleHash } from "./hash";

const at = (iso: string): number => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) throw new RangeError(`Not a time: ${iso}`);
  return t;
};

// ---------------------------------------------------------------- cohorts

export interface CohortTrade {
  readonly id: string;
  /** The stored grade, or null for a trade not graded yet. */
  readonly snapshot: Pick<GradeSnapshot, "model" | "groups" | "gradedAt" | "discretionary"> | null;
}

export interface Cohort<T extends CohortTrade> {
  /** `<model id>:<rule_hash>`. */
  readonly key: string;
  readonly modelId: string;
  readonly hash: string;
  /** The earliest grade in the cohort (ISO instant), for "Rules as of <date>". */
  readonly firstGradedAt: string;
  /** The latest grade in the cohort (ISO instant): the newest cohort is the model's current one. */
  readonly lastGradedAt: string;
  readonly trades: readonly T[];
}

export interface Cohorts<T extends CohortTrade> {
  /** Oldest first by first grade. */
  readonly cohorts: readonly Cohort<T>[];
  /** "Not graded yet": never in a cohort. */
  readonly notGraded: readonly T[];
  /** Graded as discretionary (Q186): shown apart, never in a cohort. */
  readonly discretionary: readonly T[];
}

/** Groups graded trades by model and `rule_hash`. The trades keep their input order inside a cohort. */
export function cohorts<T extends CohortTrade>(trades: readonly T[]): Cohorts<T> {
  const map = new Map<string, { modelId: string; hash: string; first: string; last: string; trades: T[] }>();
  const notGraded: T[] = [];
  const discretionary: T[] = [];
  for (const t of trades) {
    const s = t.snapshot;
    if (!s) {
      notGraded.push(t);
      continue;
    }
    if (s.discretionary) {
      discretionary.push(t);
      continue;
    }
    const hash = ruleHash(s);
    const key = `${s.model.id}:${hash}`;
    const c = map.get(key);
    if (!c) map.set(key, { modelId: s.model.id, hash, first: s.gradedAt, last: s.gradedAt, trades: [t] });
    else {
      c.trades.push(t);
      if (at(s.gradedAt) < at(c.first)) c.first = s.gradedAt;
      if (at(s.gradedAt) > at(c.last)) c.last = s.gradedAt;
    }
  }
  const list = [...map.entries()]
    .map(([key, c]) => ({ key, modelId: c.modelId, hash: c.hash, firstGradedAt: c.first, lastGradedAt: c.last, trades: c.trades }))
    .sort((a, b) => at(a.firstGradedAt) - at(b.firstGradedAt) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { cohorts: list, notGraded, discretionary };
}

/** A model's current cohort: the one graded most recently, or null when the model has none. */
export function currentCohort<T extends CohortTrade>(all: Cohorts<T>, modelId: string): Cohort<T> | null {
  let best: Cohort<T> | null = null;
  for (const c of all.cohorts) if (c.modelId === modelId && (!best || at(c.lastGradedAt) > at(best.lastGradedAt))) best = c;
  return best;
}

// ---------------------------------------------------------------- sequence curve

export interface SequenceTrade {
  readonly id: string;
  /** ISO instants (a backtest trade keeps the replayed market times). */
  readonly openedAt: string;
  readonly closedAt: string;
  /** Net R after commission and swap; null for a trade with no R. */
  readonly r: number | null;
}

export interface SequencePoint {
  /** Trade number #1…#N, over trades with R. */
  readonly n: number;
  readonly tradeId: string;
  /** This trade's R after the friction. */
  readonly r: number;
  readonly cumR: number;
  /** The fall from the curve's highest point so far (≤ 0); the curve starts at 0 before #1. */
  readonly drawdownR: number;
}

export interface SequenceCurve {
  readonly points: readonly SequencePoint[];
  /** Trades with R used. */
  readonly withR: number;
  /** Trades with no R, left out and counted ("of N with R"). */
  readonly withoutR: number;
  /** The deepest fall (≤ 0), 0 with no points. */
  readonly maxDrawdownR: number;
  readonly totalR: number;
}

/** Guardrail 2: `opened_at ASC, closed_at ASC, id ASC`, so equal times never reorder #1…#N. */
export function sequenceOrder<T extends Pick<SequenceTrade, "id" | "openedAt" | "closedAt">>(trades: readonly T[]): T[] {
  return [...trades].sort(
    (a, b) => at(a.openedAt) - at(b.openedAt) || at(a.closedAt) - at(b.closedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * Cumulative net R by trade number, and its drawdown in R. `frictionR` (Q178: R per trade, ≥ 0) is
 * taken off each trade with R; Compare passes it on the backtest side only.
 */
export function sequenceCurve(trades: readonly SequenceTrade[], frictionR = 0): SequenceCurve {
  if (!Number.isFinite(frictionR) || frictionR < 0) throw new RangeError("Friction must be 0R or more per trade");
  const ordered = sequenceOrder(trades);
  const points: SequencePoint[] = [];
  let cum = 0;
  let peak = 0;
  let maxDd = 0;
  let withoutR = 0;
  for (const t of ordered) {
    if (t.r === null || !Number.isFinite(t.r)) {
      withoutR++;
      continue;
    }
    const r = t.r - frictionR;
    cum += r;
    if (cum > peak) peak = cum;
    const dd = cum - peak;
    if (dd < maxDd) maxDd = dd;
    points.push({ n: points.length + 1, tradeId: t.id, r, cumR: cum, drawdownR: dd });
  }
  return { points, withR: points.length, withoutR, maxDrawdownR: maxDd, totalR: cum };
}

// ---------------------------------------------------------------- adherence drift

export interface DriftTrade {
  readonly snapshot: Pick<GradeSnapshot, "groups" | "gradedAt" | "r" | "discretionary">;
}

export interface FollowRate {
  readonly met: number;
  /** Met + missed, over graded trades with R (as `ruleStats`, Q157). */
  readonly decided: number;
  /** Met ÷ decided in %, null with nothing decided. */
  readonly ratePct: number | null;
}

export interface DriftRow {
  readonly ruleId: string;
  /** The rule's text as last graded, on either side (Q-D). */
  readonly text: string;
  readonly live: FollowRate;
  readonly backtest: FollowRate;
  /** Live − backtest, in percentage points; null when either side has nothing decided ("—"). */
  readonly deltaPts: number | null;
  /** Under the sample threshold on either side: greyed. */
  readonly lowSample: boolean;
  /** Not in the model's current rules (Q-D): marked "no longer in the model". */
  readonly retired: boolean;
}

/** Figures with fewer decided trades than this are greyed (design-direction §4). */
export const DRIFT_MIN_DECIDED = 10;

function rates(trades: readonly DriftTrade[], texts: Map<string, { text: string; at: number }>): Map<string, { met: number; decided: number }> {
  const out = new Map<string, { met: number; decided: number }>();
  for (const t of trades) {
    const s = t.snapshot;
    if (s.discretionary) continue; // Q186: shown apart, never in the drift.
    for (const g of s.groups)
      for (const rule of g.rules) {
        const when = at(s.gradedAt);
        const seen = texts.get(rule.id);
        if (!seen || when >= seen.at) texts.set(rule.id, { text: rule.text, at: when });
        if (s.r === null) continue;
        if (rule.result !== "met" && rule.result !== "missed") continue;
        const c = out.get(rule.id) ?? { met: 0, decided: 0 };
        c.decided++;
        if (rule.result === "met") c.met++;
        out.set(rule.id, c);
      }
  }
  return out;
}

const rateOf = (c: { met: number; decided: number } | undefined): FollowRate =>
  c && c.decided ? { met: c.met, decided: c.decided, ratePct: (c.met / c.decided) * 100 } : { met: c?.met ?? 0, decided: c?.decided ?? 0, ratePct: null };

/**
 * Rule-by-rule adherence drift, Δ = live − backtest. Rows are sorted by |Δ| (largest first), rows
 * with no Δ last, then by text. `currentRuleIds` (the model's rules now) marks the others "no longer
 * in the model" (Q-D).
 */
export function adherenceDrift(live: readonly DriftTrade[], backtest: readonly DriftTrade[], currentRuleIds: ReadonlySet<string>): DriftRow[] {
  const texts = new Map<string, { text: string; at: number }>();
  const l = rates(live, texts);
  const b = rates(backtest, texts);
  const rows: DriftRow[] = [];
  for (const [ruleId, { text }] of texts) {
    const lr = rateOf(l.get(ruleId));
    const br = rateOf(b.get(ruleId));
    if (!lr.decided && !br.decided) continue;
    rows.push({
      ruleId,
      text,
      live: lr,
      backtest: br,
      deltaPts: lr.ratePct !== null && br.ratePct !== null ? lr.ratePct - br.ratePct : null,
      lowSample: lr.decided < DRIFT_MIN_DECIDED || br.decided < DRIFT_MIN_DECIDED,
      retired: !currentRuleIds.has(ruleId),
    });
  }
  return rows.sort((x, y) => {
    if (x.deltaPts === null || y.deltaPts === null) {
      if (x.deltaPts !== y.deltaPts) return x.deltaPts === null ? 1 : -1;
    } else if (Math.abs(y.deltaPts) !== Math.abs(x.deltaPts)) return Math.abs(y.deltaPts) - Math.abs(x.deltaPts);
    return x.text.localeCompare(y.text);
  });
}
