import type { DriftRow, GradeSnapshot } from "@chartemis/core";

/** What the breakdown reads from a backtest trade: its grade, with R as graded (Q121). */
export interface GapTrade {
  readonly snapshot: Pick<GradeSnapshot, "groups" | "discretionary" | "r"> | null;
}

/**
 * The gap breakdown on Compare (audit P1-1, 9 Dec 2026): why live expectancy differs from the
 * backtest's, as a waterfall in R per trade that always adds up.
 *
 * - Start: the backtest's expectancy before friction.
 * - Friction: minus the friction set on the page (Q178).
 * - One step per drifting rule: (live miss rate − backtest miss rate) × the rule's effect, where the
 *   effect is the backtest's missed average R − kept average R (replay is the cleaner measure). A rule
 *   with no kept or no missed backtest trade has no effect to price and falls into the remainder.
 * - Other rules: the rules past the top `GAP_MAX_RULES`, and rules under 0.005R each, summed.
 * - Outcome variance and overlap: whatever is left, so the steps add to the end exactly. Misses on one
 *   trade overlap (two missed rules share one result), and that overlap lands here too.
 * - End: live expectancy.
 *
 * Rates and effects are over graded trades with R **as graded** (the snapshot's, Q121), met or
 * missed, as the drift table counts them (Q157), so both come from one population;
 * discretionary trades are left out (Q186). Pure; no database.
 */

export interface GapStep {
  readonly key: string;
  readonly label: string;
  /** R per trade this step adds (negative = it widens a shortfall). */
  readonly r: number;
  /** For a rule: live and backtest miss rates in %, and the backtest's R per miss. */
  readonly rule?: { readonly liveMissPct: number; readonly backtestMissPct: number; readonly perMissR: number; readonly retired: boolean };
  /** Under the sample threshold on either side (the drift row's), greyed. */
  readonly lowSample: boolean;
}

export interface GapBreakdown {
  readonly startR: number;
  readonly endR: number;
  readonly steps: readonly GapStep[];
}

/** Rules shown one by one; the rest are summed into "Other rules". */
export const GAP_MAX_RULES = 5;
/** A rule step smaller than this (in R per trade) is not drawn on its own. */
const MIN_STEP_R = 0.005;

/**
 * Null when either side has no expectancy (no trade with R): there is no gap to explain.
 * `backtestRawR` is the backtest's expectancy before friction.
 */
export function gapBreakdown(input: {
  readonly backtest: readonly GapTrade[];
  readonly backtestRawR: number | null;
  readonly liveR: number | null;
  readonly frictionR: number;
  readonly drift: readonly DriftRow[];
}): GapBreakdown | null {
  const { backtestRawR: startR, liveR: endR } = input;
  if (startR === null || endR === null) return null;
  const effects = ruleEffects(input.backtest);

  const rules: GapStep[] = [];
  for (const d of input.drift) {
    if (d.live.ratePct === null || d.backtest.ratePct === null) continue;
    const perMissR = effects.get(d.ruleId);
    if (perMissR === undefined) continue;
    const liveMissPct = 100 - d.live.ratePct;
    const backtestMissPct = 100 - d.backtest.ratePct;
    const r = ((liveMissPct - backtestMissPct) / 100) * perMissR;
    rules.push({ key: `rule:${d.ruleId}`, label: d.text, r, rule: { liveMissPct, backtestMissPct, perMissR, retired: d.retired }, lowSample: d.lowSample });
  }
  rules.sort((a, b) => Math.abs(b.r) - Math.abs(a.r) || a.label.localeCompare(b.label));
  const big = rules.filter((x) => Math.abs(x.r) >= MIN_STEP_R);
  const shown = big.slice(0, GAP_MAX_RULES);
  const rest = rules.filter((x) => !shown.includes(x) && x.r !== 0);

  const steps: GapStep[] = [];
  if (input.frictionR) steps.push({ key: "friction", label: "Friction", r: -input.frictionR, lowSample: false });
  steps.push(...shown);
  if (rest.length) steps.push({ key: "other-rules", label: `${rest.length} other ${rest.length === 1 ? "rule" : "rules"}`, r: sum(rest.map((s) => s.r)), lowSample: rest.some((s) => s.lowSample) });
  const explained = sum(steps.map((s) => s.r));
  steps.push({ key: "variance", label: "Outcome variance and overlap", r: endR - startR - explained, lowSample: false });
  return { startR, endR, steps };
}

/** Each rule's backtest effect: missed average R − kept average R, when both exist. */
function ruleEffects(trades: readonly GapTrade[]): Map<string, number> {
  const acc = new Map<string, { kept: number; keptN: number; missed: number; missedN: number }>();
  for (const t of trades) {
    const s = t.snapshot;
    if (!s || s.discretionary || s.r === null) continue;
    for (const g of s.groups)
      for (const rule of g.rules) {
        if (rule.result !== "met" && rule.result !== "missed") continue;
        const a = acc.get(rule.id) ?? { kept: 0, keptN: 0, missed: 0, missedN: 0 };
        if (rule.result === "met") {
          a.kept += s.r;
          a.keptN++;
        } else {
          a.missed += s.r;
          a.missedN++;
        }
        acc.set(rule.id, a);
      }
  }
  const out = new Map<string, number>();
  for (const [id, a] of acc) if (a.keptN && a.missedN) out.set(id, a.missed / a.missedN - a.kept / a.keptN);
  return out;
}

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
