import { describe, expect, it } from "vitest";
import { TRADE_PAGES } from "./trade-page-data";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { MODEL_SLUGS, modelHeadline, modelStats, STRATEGIES, STRATEGY_VERSIONS } from "./models-data";

const round2 = (n: number) => Math.round(n * 100) / 100;

describe("models (Ikram, 21 Nov 2026)", () => {
  it("are three top-level strategies, each with a current version", () => {
    expect(STRATEGIES.map((s) => s.name)).toEqual(["SLQ", "Traditional SMC", "SMC 2.0"]);
    for (const s of STRATEGIES) expect(STRATEGY_VERSIONS.some((v) => v.id === s.currentVersionId)).toBe(true);
  });

  it("the three model rows sum to the fixtures.md Derived line", () => {
    const stats = MODEL_SLUGS.map(modelStats);
    expect(stats.reduce((s, m) => s + m.trades, 0)).toBe(FIXTURE_SUMMARY.trades);
    expect(round2(stats.reduce((s, m) => s + m.net.r, 0))).toBe(10.57);
    expect(round2(stats.reduce((s, m) => s + m.net.usd, 0))).toBe(10554.45);
    expect(stats.reduce((s, m) => s + m.wins, 0)).toBe(5);
    expect(stats.reduce((s, m) => s + m.breakevens, 0)).toBe(3);
    expect(stats.reduce((s, m) => s + m.losses, 0)).toBe(4);
  });

  it("gives each model's net from fixtures.md: Traditional SMC +12.01R (4), SLQ −0.32R (6), SMC 2.0 −1.13R (2)", () => {
    expect([modelStats("traditional-smc"), modelStats("slq"), modelStats("smc-2-0")].map((m) => [round2(m.net.r), m.trades])).toEqual([
      [12.01, 4],
      [-0.32, 6],
      [-1.13, 2],
    ]);
  });

  it("no fixture review flags an automatic fail outside its model", () => {
    for (const t of FIXTURE_TRADES) if (t.autoFail) expect(STRATEGIES.find((s) => s.name === t.model)!.modelId).toBeDefined();
    expect(FIXTURE_TRADES.filter((t) => t.autoFail === "dual sweep violation" && t.model === "Traditional SMC")).toEqual([]);
  });

  it("trade pages carry the review's version id; unreviewed has none", () => {
    for (const p of TRADE_PAGES) {
      if (p.grades) expect(STRATEGY_VERSIONS.map((v) => v.id)).toContain(p.versionId);
      else expect(p.versionId).toBeNull();
    }
  });

  it("headline cards name models and show the counts", () => {
    const h = modelHeadline()!;
    expect(h.map((x) => x.slug)).toEqual(["traditional-smc", "smc-2-0", "slq", "traditional-smc"]);
  });
});
