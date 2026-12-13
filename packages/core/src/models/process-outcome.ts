import { tradeResult, type TradeResult } from "../stats/result";
import type { LetterGrade } from "./letter";

/**
 * Rules vs results groups full and partial passes together. The original keys and `kept`
 * flag are also used by saved filters. Neither implies that every rule was kept.
 * Worked out on read from the stored grade (its verdict, kept in `LetterGrade`: ✕ = a rule break)
 * and the trade's result, so no saved grade changes (non-negotiable 3). A discretionary trade, an
 * ungraded one, or one with no R has none: it sits apart.
 */
export type ProcessOutcome = "earned-win" | "good-loss" | "lucky-win" | "earned-loss" | "kept-breakeven" | "broke-breakeven";

/** Best first: the two model passes, then the two rule breaks, then breakevens. */
export const PROCESS_OUTCOME_ORDER: readonly ProcessOutcome[] = ["earned-win", "good-loss", "lucky-win", "earned-loss", "kept-breakeven", "broke-breakeven"];

export const PROCESS_OUTCOME_LABELS: Readonly<Record<ProcessOutcome, { readonly label: string; readonly kept: boolean; readonly description: string }>> = {
  "earned-win": { label: "Passed model · won", kept: true, description: "Passed the model and won." },
  "good-loss": { label: "Passed model · lost", kept: true, description: "Passed the model and lost." },
  "lucky-win": { label: "Rule break · won", kept: false, description: "Broke a rule and won." },
  "earned-loss": { label: "Rule break · lost", kept: false, description: "Broke a rule and lost." },
  "kept-breakeven": { label: "Passed model · breakeven", kept: true, description: "Passed the model and closed within ±0.1R." },
  "broke-breakeven": { label: "Rule break · breakeven", kept: false, description: "Broke a rule and closed within ±0.1R." },
};

/** Whether a stored grade passed its model: true for a full or partial pass, false on a rule break, null with no grade class. */
export function keptRules(grade: LetterGrade | null): boolean | null {
  return grade === null ? null : grade !== "X";
}

/** The trade's process-vs-outcome result, or null (not graded, discretionary, or no R). */
export function processOutcome(kept: boolean | null, result: TradeResult | null): ProcessOutcome | null {
  if (kept === null || result === null) return null;
  if (result === "breakeven") return kept ? "kept-breakeven" : "broke-breakeven";
  if (kept) return result === "win" ? "earned-win" : "good-loss";
  return result === "win" ? "lucky-win" : "earned-loss";
}

/** One result's trades and their summed net R (null when none had R). */
export interface ProcessCell {
  readonly trades: number;
  readonly netR: number | null;
}

/** The fields `processTally` reads from a trade. */
export interface ProcessTallyTrade {
  readonly letter?: LetterGrade | null;
  readonly discretionary?: boolean;
  readonly graded?: boolean;
  readonly r: number | null;
  readonly breakevenR?: number;
}

/**
 * Trades counted by process-vs-outcome result, each cell with its net R. Discretionary graded trades
 * are counted apart; ungraded trades and trades with no R are left out.
 */
export function processTally(
  trades: readonly ProcessTallyTrade[],
  breakevenR: number,
): { readonly cells: Readonly<Record<ProcessOutcome, ProcessCell>>; readonly discretionary: number } {
  const acc = Object.fromEntries(PROCESS_OUTCOME_ORDER.map((o) => [o, { trades: 0, netR: null as number | null }])) as Record<ProcessOutcome, { trades: number; netR: number | null }>;
  let discretionary = 0;
  for (const t of trades) {
    if (t.discretionary) {
      if (t.graded || t.letter) discretionary++;
      continue;
    }
    const o = processOutcome(keptRules(t.letter ?? null), tradeResult(t.r, t.breakevenR ?? breakevenR));
    if (!o) continue;
    const c = acc[o];
    c.trades++;
    c.netR = (c.netR ?? 0) + (t.r ?? 0);
  }
  return { cells: acc, discretionary };
}
