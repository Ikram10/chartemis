import { describe, expect, it } from "vitest";
import { RULES } from "./rules";
import { checkTradeTags, TAXONOMY, tagsFor } from "./taxonomy";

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

  it("checkTradeTags accepts a valid SLQ trade and a valid SMC trade", () => {
    expect(
      checkTradeTags("slq", [
        { category: "setups", value: "slq lull sweep london" },
        { category: "setups", value: "counter trend" },
        { category: "setups", value: "pd swept" },
        { category: "news", value: "no news" },
        { category: "mistakes", value: "market chased" },
      ]),
    ).toEqual([]);
    expect(
      checkTradeTags("smc", [
        { category: "setups", value: "london sweep asia" },
        { category: "trend", value: "trending" },
        { category: "poi", value: "strong" },
        { category: "premiumDiscount", value: "discount" },
      ]),
    ).toEqual([]);
  });

  it("checkTradeTags: dual sweep violation is a mistake for SLQ and SMC 2.0 only (Q55)", () => {
    const mistake = { category: "mistakes", value: "dual sweep violation" };
    expect(checkTradeTags("smc", [{ category: "setups", value: "london sweep asia" }, mistake])).toEqual([
      "dual sweep violation is not tagged on smc trades",
    ]);
    expect(checkTradeTags("slq", [{ category: "setups", value: "slq ny sweep london" }, { category: "setups", value: "pro trend" }, mistake])).toEqual([]);
    expect(checkTradeTags("smc 2.0", [{ category: "setups", value: "smc 2.0 m5 liquidation" }, mistake])).toEqual([]);
  });

  it("checkTradeTags rejects SMC-only categories, a missing or double pro/counter, and cross-model setups", () => {
    const slqSetup = { category: "setups", value: "slq ny sweep london" };
    expect(checkTradeTags("slq", [slqSetup, { category: "setups", value: "pro trend" }, { category: "poi", value: "strong" }])).toEqual([
      "Point of Interest is not tagged on slq trades",
    ]);
    expect(checkTradeTags("slq", [slqSetup])).toEqual(["needs one slq trend tag"]);
    expect(
      checkTradeTags("slq", [slqSetup, { category: "setups", value: "pro trend" }, { category: "setups", value: "counter trend" }]),
    ).toEqual(["only one slq trend tag allowed, has 2"]);
    expect(checkTradeTags("smc", [{ category: "setups", value: "london sweep asia" }, { category: "setups", value: "pro trend" }])).toEqual([
      "pro trend belongs to slq, not smc",
    ]);
    expect(checkTradeTags("slq", [{ category: "setups", value: "pro trend" }])).toEqual(["needs exactly one slq setup tag, has 0"]);
  });

  it("Trend, Premium/Discount and Point of Interest are SMC only; Model is the three models; the rest apply to every trade", () => {
    const scoped = TAXONOMY.filter((c) => c.models).map((c) => c.id);
    expect(scoped).toEqual(["model", "trend", "premiumDiscount", "poi"]);
    for (const id of ["trend", "premiumDiscount", "poi"]) expect(TAXONOMY.find((c) => c.id === id)?.models).toEqual(["smc", "smc 2.0"]);
    expect(TAXONOMY.find((c) => c.id === "model")?.models).toEqual(["slq", "smc", "smc 2.0"]);
  });

  it("checkTradeTags: a discretion trade carries the discretion setup plus News, Execution Window, Session and Mistakes (Q29)", () => {
    const setup = { category: "setups", value: "discretion" };
    expect(
      checkTradeTags("discretion", [
        setup,
        { category: "news", value: "no news" },
        { category: "executionWindow", value: "8 - 9am" },
        { category: "session", value: "london" },
        { category: "mistakes", value: "market chased" },
        { category: "mistakes", value: "wrong trigger" },
      ]),
    ).toEqual([]);
    expect(checkTradeTags("discretion", [])).toEqual(["needs exactly one discretion setup tag, has 0"]);
    expect(
      checkTradeTags("discretion", [
        setup,
        { category: "model", value: "slq" },
        { category: "trend", value: "trending" },
        { category: "poi", value: "strong" },
        { category: "premiumDiscount", value: "discount" },
        { category: "mistakes", value: "dual sweep violation" },
        { category: "setups", value: "pro trend" },
      ]),
    ).toEqual([
      "Model is not tagged on discretion trades",
      "Trend is not tagged on discretion trades",
      "Point of Interest is not tagged on discretion trades",
      "Premium/Discount is not tagged on discretion trades",
      "dual sweep violation is not tagged on discretion trades",
      "pro trend belongs to slq, not discretion",
    ]);
    expect(checkTradeTags("slq", [setup, { category: "setups", value: "pro trend" }])).toEqual([
      "discretion belongs to discretion, not slq",
      "needs exactly one slq setup tag, has 0",
    ]);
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

describe("emotions (master-plan §1, Ikram 18 Nov 2026)", () => {
  it("lists twelve emotions, four positive and eight negative, none twice", () => {
    const all = [...RULES.emotions.value.positive, ...RULES.emotions.value.negative];
    expect(RULES.emotions.value.positive).toEqual(["Calm", "Focused", "Confident", "Patient"]);
    expect(all).toHaveLength(12);
    expect(new Set(all).size).toBe(12);
  });
});
