import type { ModelTemplateKey, TradingModel } from "@chartemis/core";

/**
 * The lab's sample auto-checks (V1.1 P1-10): SLQ's window rule and risk rule are "Checked for you",
 * so the rules editor and grading show them. A lab setting only; the templates themselves set none.
 * The Models lab and the grading lab share it, so the two never disagree.
 */
const SAMPLE_AUTO: Readonly<Record<string, "window" | "risk-cap">> = { "Inside an execution window.": "window", "≤ 1% risk.": "risk-cap" };

export const withSampleAuto = (m: TradingModel, key: ModelTemplateKey): TradingModel =>
  key !== "slq" ? m : { ...m, groups: m.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (SAMPLE_AUTO[r.text] && r.kind !== "info" ? { ...r, autoCheck: SAMPLE_AUTO[r.text] } : r)) })) };
