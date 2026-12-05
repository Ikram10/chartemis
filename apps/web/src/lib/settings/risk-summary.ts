import type { RiskSettings } from "@chartemis/core";

/** One account's balance, for the Risk page's summary rail (V1.1 P1-2). */
export interface SummaryBalance {
  readonly id: string;
  readonly name: string;
  readonly symbol: string;
  readonly balance: number;
}

export interface SummaryLine {
  readonly label: string;
  /** The rule in money on this balance: "$1,049.87". */
  readonly money: number;
  /** How it is worked out: "1% of the balance". */
  readonly basis: string;
}

const pct = (n: number) => `${Number(Math.abs(n).toFixed(2))}%`;

/**
 * What your risk rules mean in money on one balance: the rail beside the Risk form shows these as you
 * type, so a percentage never has to be worked out by hand. Rules that are off give no line. Money is
 * the balance now (realised), as the Today card's 1R uses it (D3).
 */
export function riskSummaryLines(risk: RiskSettings, balance: number): SummaryLine[] {
  const lines: SummaryLine[] = [];
  if (risk.maxRiskPct !== null) lines.push({ label: "1R, a full-risk trade", money: (balance * risk.maxRiskPct) / 100, basis: `${pct(risk.maxRiskPct)} of the balance` });
  if (risk.discretionRiskPct !== null) lines.push({ label: "A discretionary trade", money: (balance * risk.discretionRiskPct) / 100, basis: `${pct(risk.discretionRiskPct)} of the balance` });
  if (risk.dailyStopPct !== null) lines.push({ label: "Your daily stop", money: (balance * Math.abs(risk.dailyStopPct)) / 100, basis: `${pct(risk.dailyStopPct)} of the day's start` });
  if (risk.maxOpenRiskPct !== null) lines.push({ label: "Open risk, all positions", money: (balance * risk.maxOpenRiskPct) / 100, basis: `${pct(risk.maxOpenRiskPct)} of the balance` });
  if (risk.drawdown) {
    lines.push({ label: "Risk is cut after a fall of", money: (balance * Math.abs(risk.drawdown.triggerPct)) / 100, basis: `${pct(risk.drawdown.triggerPct)} from the peak` });
    lines.push({ label: "Then a trade risks", money: (balance * risk.drawdown.reducedRiskPct) / 100, basis: `${pct(risk.drawdown.reducedRiskPct)} of the balance` });
  }
  return lines;
}

/** Trades per day as words, or null when off. */
export const tradesPerDayText = (risk: RiskSettings): string | null =>
  risk.maxTradesPerDay === null ? null : `At most ${risk.maxTradesPerDay} trade${risk.maxTradesPerDay === 1 ? "" : "s"} a day`;
