/** S4 Risk preview scenarios and balances, shared by the lab pages (server) and their stores (client). */
import type { SummaryBalance } from "@/lib/settings/risk-summary";

export const RISK_SCENARIOS = ["slow", "failed", "conflict", "accounts", "elsewhere"] as const;
export type RiskScenario = (typeof RISK_SCENARIOS)[number];

export const isRiskScenario = (v: unknown): v is RiskScenario => typeof v === "string" && (RISK_SCENARIOS as readonly string[]).includes(v);

/** The lab's FTMO account at the fixture month's end balance (fixtures.md Derived line). */
export const LAB_RISK_BALANCES: readonly SummaryBalance[] = [{ id: "ftmo-100k", name: "FTMO 100k · Challenge", symbol: "$", balance: 110_554.45 }];

/** Two balances in different currencies, for the In money picker. */
export const LAB_RISK_TWO_BALANCES: readonly SummaryBalance[] = [
  ...LAB_RISK_BALANCES,
  { id: "personal-gbp", name: "Personal · GBP", symbol: "£", balance: 24_310.2 },
];
