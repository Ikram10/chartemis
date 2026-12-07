import { weekdayOf, type AnalyticsTrade } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { sizeSections, winsLossesView } from "./buckets";

type Sized = AnalyticsTrade & { readonly sizeUnit?: string };

function trade(id: string, r: number, lots: number, sizeUnit?: string): Sized {
  const day = "2026-11-05";
  const at = new Date(`${day}T09:00:00Z`);
  return {
    id,
    r,
    risk: 1000,
    net: r * 1000,
    gross: r * 1000 + 50,
    commission: 50,
    swap: 0,
    lots,
    pips: r * 10,
    direction: "long",
    openedAt: new Date(at.getTime() - 3_600_000),
    closedAt: at,
    symbol: "EUR/USD",
    day,
    opened: { day, weekday: weekdayOf(day), hour: 8, minute: 0 },
    model: "m1",
    discretionary: false,
    session: "London",
    window: null,
    tags: [],
    graded: false,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
    ...(sizeUnit ? { sizeUnit } : {}),
  };
}

describe("position size bands per unit (V1.2 P2-a)", () => {
  it("one unit keeps one section, as before", () => {
    const s = sizeSections([trade("a", 1, 1), trade("b", -1, 2)], 0.1);
    expect(s.map((x) => [x.id, x.title, x.column, x.unit])).toEqual([["lots", "Position size", "Lots", "lot"]]);
    expect(s[0]!.buckets.reduce((n, b) => n + b.trades, 0)).toBe(2);
  });

  it("lots and contracts are never banded together: one section each, each with only its own trades", () => {
    const s = sizeSections([trade("a", 1, 1), trade("b", -1, 3, "contract"), trade("c", 2, 5, "contract")], 0.1);
    expect(s.map((x) => [x.id, x.title, x.column])).toEqual([
      ["size-contract", "Position size: contracts", "Contracts"],
      ["size-lot", "Position size: lots", "Lots"],
    ]);
    expect(s.map((x) => x.buckets.reduce((n, b) => n + b.trades, 0))).toEqual([2, 1]);
  });

  it("wins vs losses gives no average size across units", () => {
    const mixed = winsLossesView([trade("a", 1, 1), trade("b", 1, 3, "contract"), trade("c", -1, 2)], { breakevenR: 0.1 });
    expect(mixed.sizeUnit).toBeNull();
    expect([mixed.win.avgLots, mixed.loss.avgLots]).toEqual([null, null]);
    const one = winsLossesView([trade("a", 1, 1, "contract"), trade("c", -1, 3, "contract")], { breakevenR: 0.1 });
    expect(one.sizeUnit).toBe("contract");
    expect([one.win.avgLots, one.loss.avgLots]).toEqual([1, 3]);
  });
});
