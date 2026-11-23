import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { STRATEGY_VERSIONS } from "./models-data";
import { PERSONAL_RULES } from "./settings-data";

describe("Phase 2 guards", () => {
  it("a published version keeps the rules and taxonomy it was graded on", () => {
    expect(STRATEGY_VERSIONS.length).toBeGreaterThan(0);
    for (const v of STRATEGY_VERSIONS) {
      expect(v.rulesVersion).toBe("2026-11-18.1");
      expect(v.taxonomyVersion).toBe("2026-11-18.1");
    }
  });

  it("the drawdown label states the −5% condition, as risk_management §3 does (Q82)", () => {
    const doc = readFileSync(resolve(__dirname, "../../../../docs/trading/risk_management.md"), "utf8");
    expect(doc).toContain("better than −5%");
    expect(PERSONAL_RULES.find((r) => r.label === "Drawdown rule")?.value).toContain("equity is better than −5%");
  });
});
