import { describe, expect, it } from "vitest";
import { LAB_KPIS } from "./app-shell-trades";
import { compareGroups } from "./reports-data";
import { labKpisFor } from "./filter-data";

describe("lab filters (Phase 5A)", () => {
  it("no filter gives the approved KPI row (fixtures.md Derived line)", () => {
    expect(labKpisFor({}).kpis).toEqual(LAB_KPIS);
    expect(LAB_KPIS.netR).toBeCloseTo(10.57, 2);
  });

  it("a symbol filter gives the Compare group's figures", () => {
    const [eur] = compareGroups();
    const k = labKpisFor({ symbol: "EUR/USD" }).kpis!;
    expect(k.trades).toBe(eur.rows.length);
    expect(k.netR).toBeCloseTo(eur.stats.net.r, 9);
  });

  it("a date range narrows to its days; nothing matching gives no row", () => {
    expect(labKpisFor({ range: "custom", from: "2026-11-16", to: "2026-11-20" }).kpis!.trades).toBe(4);
    expect(labKpisFor({ range: "last-month" }).kpis).toBeNull();
  });
});
