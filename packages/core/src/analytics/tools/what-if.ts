/**
 * What-If (Phase 5F, docs/phases/phase-5.md): the report figures had the trades been run another
 * way, beside the real ones. Hypothetical only: it never changes a trade.
 *
 * - **Target at X R:** a trade changes only with evidence its price reached X: its best exit was at
 *   or past X stop distances (capped to X), or a typed MFE reached X (raised to X). The exit's
 *   distance is read from prices (`exitR`), never from money, which converts at each exit's rate on
 *   a USD/CAD trade (rules-auditor, 1 Dec); without prices, gross R stands in. Its own costs stay, so the
 *   new net R = X − (gross R − net R), and R stays after costs (non-negotiable 2). Every other trade
 *   is left as it was and counted.
 * - **Skip models:** trades on the chosen models are left out (`null` = no model; discretionary
 *   trades by their own switch).
 * - **Time cut-off:** trades opened at or after HH:MM (the user's zone, `opened`) are left out.
 */

import { DEFAULT_BREAKEVEN_R } from "../../trade/r";
import { reportStats, type ReportStats } from "../../stats/period";
import type { AnalyticsTrade } from "../trade";

export interface WhatIfScenario {
  /** Target in R (gross, before costs), > 0; absent = keep every exit. */
  readonly targetR?: number;
  /** Model ids to leave out; `null` in the list = trades with no model. */
  readonly skipModels?: readonly (string | null)[];
  readonly skipDiscretionary?: boolean;
  /** Leave out trades opened at or after this time of day ("HH:MM", the user's zone). */
  readonly cutoff?: string;
}

export interface WhatIfResult<T extends AnalyticsTrade> {
  readonly real: ReportStats;
  readonly hypothetical: ReportStats;
  /** The trades as they would have been, in close order (the changed ones rewritten). */
  readonly trades: readonly T[];
  readonly changed: { readonly capped: number; readonly raised: number };
  /** Under a target: trades whose best exit was exactly at it (nothing to change). */
  readonly atTarget: number;
  readonly leftOut: { readonly model: number; readonly cutoff: number };
  /** Under a target: trades left as they were because nothing shows the target was reached, and trades with no R. */
  readonly unchanged: { readonly noEvidence: number; readonly noR: number };
}

const minutesOf = (hhmm: string) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** The trade rewritten to close at `x` R gross, its costs kept. */
function atTarget<T extends AnalyticsTrade>(t: T, x: number): T {
  const risk = t.risk!;
  const grossR = t.gross / risk;
  const costR = grossR - t.r!;
  const r = x - costR;
  return { ...t, r, net: r * risk, gross: x * risk, pips: grossR !== 0 ? t.pips * (x / grossR) : t.pips };
}

/**
 * `mfeR` gives a trade's typed MFE in R of its stop distance (core `excursionInR`), or null;
 * `exitR` its best exit's distance from entry in stop distances, from prices, or null.
 * `breakevenR` is the band for figures when a trade has none of its own.
 */
export function whatIf<T extends AnalyticsTrade>(
  trades: readonly T[],
  scenario: WhatIfScenario,
  opts: { readonly mfeR?: (t: T) => number | null; readonly exitR?: (t: T) => number | null; readonly breakevenR?: number } = {},
): WhatIfResult<T> {
  const band = opts.breakevenR ?? DEFAULT_BREAKEVEN_R;
  const cut = scenario.cutoff ? minutesOf(scenario.cutoff) : null;
  const skip = new Set(scenario.skipModels ?? []);
  const leftOut = { model: 0, cutoff: 0 };
  const changed = { capped: 0, raised: 0 };
  const unchanged = { noEvidence: 0, noR: 0 };
  let atTargetCount = 0;
  const out: T[] = [];
  for (const t of trades) {
    if ((skip.size && skip.has(t.model)) || (scenario.skipDiscretionary && t.discretionary)) {
      leftOut.model++;
      continue;
    }
    if (cut !== null && t.opened.hour * 60 + t.opened.minute >= cut) {
      leftOut.cutoff++;
      continue;
    }
    const x = scenario.targetR;
    if (x === undefined || !(x > 0)) {
      out.push(t);
      continue;
    }
    if (t.r === null || !t.risk) {
      unchanged.noR++;
      out.push(t);
      continue;
    }
    const reached = opts.exitR?.(t) ?? t.gross / t.risk;
    const mfe = opts.mfeR?.(t) ?? null;
    if (Math.abs(reached - x) <= 1e-6) {
      atTargetCount++;
      out.push(t);
    } else if (reached > x) {
      changed.capped++;
      out.push(atTarget(t, x));
    } else if (mfe !== null && mfe >= x - 1e-9) {
      changed.raised++;
      out.push(atTarget(t, x));
    } else {
      unchanged.noEvidence++;
      out.push(t);
    }
  }
  return { real: reportStats(trades, band), hypothetical: reportStats(out, band), trades: out, changed, atTarget: atTargetCount, leftOut, unchanged };
}
