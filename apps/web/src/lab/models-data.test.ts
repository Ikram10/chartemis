import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { A_PLUS_PROFILE_ANCHOR, DXY_DIRECTION_CHECK, RUBRIC_CRITERIA, type StarNumber } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { disciplineScore } from "./trades-data";
import { TRADE_PAGES } from "./trade-page-data";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import {
  autoFailRules,
  MODEL_SLUGS,
  modelHeadline,
  modelStats,
  reviewsOn,
  rowsOf,
  starRules,
  STRATEGIES,
  STRATEGY_VERSIONS,
  taxonomyFor,
} from "./models-data";

const round2 = (n: number) => Math.round(n * 100) / 100;

describe("models (Ikram, 21 Nov 2026)", () => {
  it("are three top-level strategies, each with a current version", () => {
    expect(STRATEGIES.map((s) => s.name)).toEqual(["SLQ", "Traditional SMC", "SMC 2.0"]);
    for (const s of STRATEGIES) expect(STRATEGY_VERSIONS.some((v) => v.id === s.currentVersionId)).toBe(true);
  });

  it("every fixture review carries a version id that exists, and only reviews do", () => {
    for (const t of FIXTURE_TRADES) {
      if (t.reviewed) expect(STRATEGY_VERSIONS.map((v) => v.id)).toContain(t.versionId);
      else expect(t.versionId).toBeNull();
    }
    expect(STRATEGY_VERSIONS.reduce((s, v) => s + reviewsOn(v.id), 0)).toBe(FIXTURE_TRADES.filter((t) => t.reviewed).length);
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

  it("follow rates are the star pass rates over each model's reviewed trades", () => {
    for (const slug of MODEL_SLUGS) {
      const d = disciplineScore(rowsOf(slug).map((r) => r.fixture));
      expect(starRules(slug).map((r) => r.followRatePct)).toEqual(d.starPassRatesPct);
      for (const rule of starRules(slug)) expect(rule.reviewed).toBe(d.reviewed);
    }
  });

  it("SLQ: star II followed on 3 of 5 reviewed trades (3 and 16 Nov failed it)", () => {
    const ii = starRules("slq").find((r) => r.star === 2)!;
    expect([ii.followed, ii.reviewed]).toEqual([3, 5]);
  });

  it("no fixture review flags an automatic fail outside its model", () => {
    for (const t of FIXTURE_TRADES) if (t.autoFail) expect(STRATEGIES.find((s) => s.name === t.model)!.modelId).toBeDefined();
    expect(FIXTURE_TRADES.filter((t) => t.autoFail === "dual-sweep" && t.model === "Traditional SMC")).toEqual([]);
  });

  it("trade pages carry the review's version id; unreviewed has none", () => {
    for (const p of TRADE_PAGES) {
      if (p.grades) expect(STRATEGY_VERSIONS.map((v) => v.id)).toContain(p.versionId);
      else expect(p.versionId).toBeNull();
    }
  });

  it("dual sweep is not an automatic fail of Traditional SMC", () => {
    expect(autoFailRules("traditional-smc").map((r) => r.fail.id)).not.toContain("dual-sweep");
    expect(autoFailRules("slq").find((r) => r.fail.id === "no-dxy-confirmation")!.flagged).toBe(1);
  });

  it("headline cards name models and show the counts", () => {
    const h = modelHeadline()!;
    expect(h.map((x) => x.slug)).toEqual(["traditional-smc", "smc-2-0", "slq", "traditional-smc"]);
  });

  it("SLQ carries no Trend, Point of Interest or Premium/Discount", () => {
    const ids = taxonomyFor("slq").map((c) => c.id);
    for (const id of ["trend", "poi", "premiumDiscount"]) expect(ids).not.toContain(id);
    expect(taxonomyFor("traditional-smc").map((c) => c.id)).toContain("trend");
  });

  it("dual sweep violation is not a Traditional SMC mistake (Q55)", () => {
    const mistakes = (slug: "slq" | "traditional-smc" | "smc-2-0") => taxonomyFor(slug).find((c) => c.id === "mistakes")!.tags.map((t) => t.value);
    expect(mistakes("traditional-smc")).not.toContain("dual sweep violation");
    expect(mistakes("slq")).toContain("dual sweep violation");
    expect(mistakes("smc-2-0")).toContain("dual sweep violation");
  });

  it("DXY direction check matches audit_rubric §1 word for word", () => {
    const doc = readFileSync(fileURLToPath(new URL("../../../../docs/trading/audit_rubric.md", import.meta.url)), "utf8");
    const line = DXY_DIRECTION_CHECK.map((c) => `${c.pair} ${c.direction} → DXY sweeps a ${c.dxySweeps}`).join(" · ");
    expect(doc).toContain(`**DXY direction check:** ${line}.`);
    expect(A_PLUS_PROFILE_ANCHOR.smc).toBe(A_PLUS_PROFILE_ANCHOR["smc 2.0"]);
    expect(doc).toContain(`Profile anchor: SLQ = ${A_PLUS_PROFILE_ANCHOR.slq}; SMC / SMC 2.0 = ${A_PLUS_PROFILE_ANCHOR.smc}.`);
  });
});

describe("rubric criteria match audit_rubric.md §1, cell by cell", () => {
  const doc = readFileSync(fileURLToPath(new URL("../../../../docs/trading/audit_rubric.md", import.meta.url)), "utf8").replace(/\r\n/g, "\n");
  const plain = (cell: string) => cell.replace(/\*\*/g, "").replace(/`/g, "").trim();
  const rows = doc
    .split("\n")
    .filter((line) => /^\| \*\*⭐ \d/.test(line))
    .map((line) => line.split("|").slice(2, 5).map(plain));

  it("has five star rows in the doc", () => expect(rows).toHaveLength(5));

  it("matches SLQ, Traditional SMC and SMC 2.0", () => {
    rows.forEach(([slq, smc, smc2], i) => {
      const star = (i + 1) as StarNumber;
      expect(RUBRIC_CRITERIA.slq[star]).toBe(slq);
      expect(RUBRIC_CRITERIA.smc[star]).toBe(smc);
      expect(RUBRIC_CRITERIA["smc 2.0"][star]).toBe(smc2 === "Same as Traditional SMC." ? RUBRIC_CRITERIA.smc[star] : smc2);
    });
  });
});
