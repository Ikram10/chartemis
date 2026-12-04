import type { RuleResult } from "@chartemis/core";

/**
 * How one option of a rule's Met / Missed / N/A control looks (V1.1 P0-2, ui-reviewer 4 Dec 2026).
 * Every chosen state carries an icon, so the choice never rests on colour alone. Met is quiet: grading
 * the process must not read as P&L. Only a missed hard rule on a rule-following trade is crimson (a rule
 * break, Q19); a missed check, and a hard miss on a discretionary trade (verdict "Discretionary", Q101),
 * are neutral.
 */
export type ResultLook = { className: string; icon: "check" | "x" | "minus" | null };

export function resultLook(option: RuleResult, chosen: boolean, kind: "check" | "hard", discretionary: boolean): ResultLook {
  if (!chosen) return { className: "text-muted-foreground hover:text-foreground", icon: null };
  if (option === "met") return { className: "segment-active", icon: "check" };
  if (option === "missed")
    return kind === "hard" && !discretionary
      ? { className: "bg-crimson font-medium text-background", icon: "x" }
      : { className: "bg-muted-foreground font-medium text-background", icon: "x" };
  return { className: "segment-active", icon: "minus" };
}
