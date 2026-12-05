import { TRADING_TEMPLATE_LONDON_NY, type RiskSettings } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { riskSummaryLines, tradesPerDayText } from "./risk-summary";

const OFF: RiskSettings = { maxRiskPct: null, discretionRiskPct: null, dailyStopPct: null, maxTradesPerDay: null, maxOpenRiskPct: null, drawdown: null, orderType: "any", stopNeverWidened: false };

describe("riskSummaryLines", () => {
  it("is empty with every rule off", () => {
    expect(riskSummaryLines(OFF, 100_000)).toEqual([]);
    expect(tradesPerDayText(OFF)).toBeNull();
  });

  it("puts 1% of $104,987 at $1,049.87, as the review's example", () => {
    const [line] = riskSummaryLines({ ...OFF, maxRiskPct: 1 }, 104_987);
    expect(line!.money).toBeCloseTo(1049.87, 2);
    expect(line!.basis).toBe("1% of the balance");
  });

  it("shows the daily stop and drawdown trigger as positive amounts", () => {
    const lines = riskSummaryLines({ ...OFF, dailyStopPct: -2, drawdown: { triggerPct: -5, reducedRiskPct: 0.5, restoreFraction: 0.5 } }, 100_000);
    expect(lines.map((l) => [l.label, l.money])).toEqual([
      ["Your daily stop", 2000],
      ["Risk is cut after a fall of", 5000],
      ["Then a trade risks", 500],
    ]);
  });

  it("reads the London/NY FX template", () => {
    const risk = TRADING_TEMPLATE_LONDON_NY.risk;
    const lines = riskSummaryLines(risk, 100_000);
    expect(lines[0]).toMatchObject({ label: "1R, a full-risk trade", money: (100_000 * risk.maxRiskPct!) / 100 });
  });

  it("says trades per day in words", () => {
    expect(tradesPerDayText({ ...OFF, maxTradesPerDay: 1 })).toBe("At most 1 trade a day");
    expect(tradesPerDayText({ ...OFF, maxTradesPerDay: 3 })).toBe("At most 3 trades a day");
  });
});
