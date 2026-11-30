import { realisedPath } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { realisedTradeOf } from "./fills";

const leg = (side: string, at: string, price: number, lots: number, sort = 0) => ({ side, at, price, lots, sort });

describe("a trade's legs as realised fills (5B-ii)", () => {
  it("one exit: the whole gross at the exit, half the commission at entry", () => {
    const f = realisedTradeOf({ direction: "long", lots: 2, gross: 400, commission: 20 }, [leg("buy", "2026-11-05T08:00:00Z", 1.1, 2), leg("sell", "2026-11-05T09:00:00Z", 1.101, 2)])!;
    expect(f.fills).toEqual([{ lots: 2, gross: null }, { lots: 2, gross: 400 }]);
    expect(f.at).toEqual(["2026-11-05T08:00:00Z", "2026-11-05T09:00:00Z"]);
    expect(realisedPath([f])).toEqual([-10, 380]);
  });

  it("partial closes split the gross by price move × lots, and add up to it", () => {
    const f = realisedTradeOf({ direction: "short", lots: 3, gross: 500, commission: 15 }, [
      leg("sell", "2026-11-05T08:00:00Z", 1.2, 3),
      leg("buy", "2026-11-05T09:00:00Z", 1.199, 1),
      leg("buy", "2026-11-05T10:00:00Z", 1.198, 2),
    ])!;
    const grosses = f.fills.slice(1).map((x) => x.gross!);
    expect(grosses[0]).toBeCloseTo(100, 9);
    expect(grosses[1]).toBeCloseTo(400, 9);
    expect(realisedPath([f]).at(-1)).toBeCloseTo(485, 9);
  });

  it("several entries become one opening fill", () => {
    const f = realisedTradeOf({ direction: "long", lots: 2, gross: 100, commission: 10 }, [
      leg("buy", "2026-11-05T08:00:00Z", 1.1, 1),
      leg("buy", "2026-11-05T08:05:00Z", 1.1002, 1),
      leg("sell", "2026-11-05T09:00:00Z", 1.1011, 2),
    ])!;
    expect(f.fills[0]).toEqual({ lots: 2, gross: null });
    expect(realisedPath([f])).toEqual([-5, 90]);
  });

  it("legs that can't be read honestly give null (the trade counts whole at its close)", () => {
    const t = { direction: "long" as const, lots: 2, gross: 100, commission: 10 };
    expect(realisedTradeOf(t, [])).toBeNull();
    expect(realisedTradeOf(t, [leg("buy", "2026-11-05T08:00:00Z", 1.1, 2)])).toBeNull();
    expect(realisedTradeOf(t, [leg("buy", "2026-11-05T08:00:00Z", 1.1, 2), leg("sell", "2026-11-05T09:00:00Z", 1.2, 1)])).toBeNull();
    // An exit before the last entry.
    expect(realisedTradeOf(t, [leg("buy", "2026-11-05T08:00:00Z", 1.1, 1), leg("sell", "2026-11-05T08:30:00Z", 1.2, 2), leg("buy", "2026-11-05T09:00:00Z", 1.1, 1)])).toBeNull();
  });

  it("partials that offset each other count the trade whole (no amplified split)", () => {
    expect(
      realisedTradeOf({ direction: "long", lots: 2, gross: 0, commission: 10 }, [
        leg("buy", "2026-11-05T08:00:00Z", 1.1, 2),
        leg("sell", "2026-11-05T09:00:00Z", 1.101, 1),
        leg("sell", "2026-11-05T09:10:00Z", 1.099, 1),
      ]),
    ).toBeNull();
  });

  it("a scratch with no price move splits by lots", () => {
    const f = realisedTradeOf({ direction: "long", lots: 2, gross: 0, commission: 10 }, [leg("buy", "2026-11-05T08:00:00Z", 1.1, 2), leg("sell", "2026-11-05T09:00:00Z", 1.1, 1), leg("sell", "2026-11-05T09:10:00Z", 1.1, 1)])!;
    expect(f.fills.slice(1).map((x) => x.gross)).toEqual([0, 0]);
  });
});
