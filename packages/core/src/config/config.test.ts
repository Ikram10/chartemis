import { describe, expect, it } from "vitest";
import { RULES } from "./rules";
import { TAXONOMY, tagsFor } from "./taxonomy";

/** Walk the rules object and collect every { value, src } leaf. */
function sourcedLeaves(obj: unknown, path = "RULES"): { path: string; src: unknown }[] {
  if (obj && typeof obj === "object") {
    if ("value" in obj && "src" in obj) return [{ path, src: (obj as { src: unknown }).src }];
    return Object.entries(obj).flatMap(([k, v]) => sourcedLeaves(v, `${path}.${k}`));
  }
  return [];
}

describe("rules config", () => {
  it("every rule value cites a doc section", () => {
    const leaves = sourcedLeaves({ ...RULES, version: undefined });
    expect(leaves.length).toBeGreaterThan(10);
    for (const leaf of leaves) {
      expect(typeof leaf.src, leaf.path).toBe("string");
      expect((leaf.src as string).length, leaf.path).toBeGreaterThan(3);
    }
  });

  it("matches risk_management.md v4", () => {
    expect(RULES.risk.maxRiskPct.value).toBe(1);
    expect(RULES.risk.discretionRiskPct.value).toBe(0.5);
    expect(RULES.risk.dailyStopPct.value).toBe(-2);
    expect(RULES.risk.maxTradesPerDay.value).toBe(3);
    expect(RULES.risk.maxCombinedOpenRiskPct.value).toBe(1);
    expect(RULES.risk.drawdown.value).toEqual({
      triggerPct: -5,
      reducedRiskPct: 0.5,
      restoreWhenRecoveredFraction: 0.5,
      recoveredFractionOf: "deepest-drawdown",
    });
    expect(RULES.minR.value).toEqual({ slq: 2, smc: 5, "smc 2.0": 5 });
    expect(RULES.news.windowMinutes.value).toBe(15);
  });

  it("holds no prop-firm limits (per-account data, not rules)", () => {
    expect("ftmo" in RULES).toBe(false);
  });
});

describe("taxonomy", () => {
  it("has every audit_rubric §4 category", () => {
    expect(TAXONOMY.map((c) => c.id)).toEqual([
      "model", "trend", "setups", "session", "premiumDiscount", "poi", "news", "executionWindow", "mistakes",
    ]);
  });

  it("has 18 setup tags, each tied to a model", () => {
    const setups = tagsFor("setups");
    expect(setups).toHaveLength(18);
    for (const t of setups) expect(t.model).toBeDefined();
  });

  it("SLQ tags follow playbook §8: four setups, one required pro/counter pick, optional pd swept", () => {
    const slq = tagsFor("setups").filter((t) => t.model === "slq");
    expect(slq.filter((t) => !t.pick).map((t) => t.value)).toEqual([
      "slq london sweep asia",
      "slq frankfurt sweep asia",
      "slq ny sweep london",
      "slq lull sweep london",
    ]);
    expect(slq.filter((t) => t.pick?.group === "slq trend" && t.pick.required).map((t) => t.value)).toEqual([
      "pro trend",
      "counter trend",
    ]);
    expect(slq.find((t) => t.value === "pd swept")?.pick).toEqual({ group: "slq pd", required: false });
  });

  it("Trend, Premium/Discount and Point of Interest are SMC only; the rest apply to every model", () => {
    const smcOnly = TAXONOMY.filter((c) => c.models).map((c) => c.id);
    expect(smcOnly).toEqual(["trend", "premiumDiscount", "poi"]);
    for (const id of smcOnly) expect(TAXONOMY.find((c) => c.id === id)?.models).toEqual(["smc", "smc 2.0"]);
  });

  it("has the eight audit_rubric §4 mistake tags, all active", () => {
    expect(tagsFor("mistakes").map((t) => t.value)).toEqual([
      "counter htf fade",
      "market chased",
      "entry can be refined",
      "premature breakeven",
      "pre-target exit",
      "wrong trigger",
      "dual sweep violation",
      "no dxy confirmation",
    ]);
  });

  it("smc 2.0 setup follows playbook §8: no dual sweep, one side swept allowed", () => {
    const tag = tagsFor("setups").find((t) => t.value === "smc 2.0 m5 liquidation");
    expect(tag?.description).toContain("No dual sweep (one side swept allowed)");
  });

  it("tag values are unique within each category", () => {
    for (const c of TAXONOMY) {
      const values = c.tags.map((t) => t.value);
      expect(new Set(values).size, c.id).toBe(values.length);
    }
  });
});
