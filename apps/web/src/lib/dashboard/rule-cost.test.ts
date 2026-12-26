import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RuleCostList } from "@/components/dashboard/rule-cost-card";
import { ModelsReport } from "@/components/reports/models-report";
import { LAB_MODELS_REPORT } from "@/lab/reports-figures";
import type { ModelReportLine, RuleReportLine } from "@/lib/reports/models";
import { costlyRules } from "./rule-cost";

const rule = (id: string, costR: number | null, missed = 1): RuleReportLine => ({
  id,
  group: "G",
  text: `Rule ${id}`,
  kind: "check",
  retired: false,
  applied: 10,
  kept: 10 - missed,
  missed,
  followRatePct: null,
  keptNetR: null,
  keptWinRatePct: null,
  keptProfitFactor: null,
  costR,
});
const model = (id: string, rules: RuleReportLine[]) => ({ ...LAB_MODELS_REPORT[0]!, id, name: id, rules }) as ModelReportLine;

describe("costlyRules (V1.1 P1-12, F11)", () => {
  it.each([
    [19, 1, true],
    [1, 19, true],
    [10, 10, false],
  ] as const)("shows %i kept and %i missed with the same emphasis on both screens", (kept, missed, small) => {
    const models = [model("A", [{ ...rule("a", -1.5), applied: kept + missed, kept, missed }])];
    const props = { rules: costlyRules(models), modelHref: {}, reportHref: "/reports/models", period: "November" };
    const counts = `${kept} kept · ${missed} missed`;
    const report = renderToStaticMarkup(createElement(ModelsReport, { models }));
    const tone = small ? "text-muted-foreground" : "text-terracotta";
    const cost = new RegExp(`${tone}[^"]*">−1.50R`, "g");
    expect(report.replace(/<[^>]+>/g, "").match(new RegExp(counts, "g"))).toHaveLength(2); // Headline and row.
    expect(report.match(cost)).toHaveLength(2);
    for (const compact of [true, false]) {
      const html = renderToStaticMarkup(createElement(RuleCostList, { ...props, compact }));
      expect(html).toContain(counts);
      expect(html).toMatch(cost);
    }
  });

  it("ranks the costliest rules across models, worst first, three at most", () => {
    const out = costlyRules([model("A", [rule("a1", -0.5), rule("a2", -2.1), rule("a3", 0.4)]), model("B", [rule("b1", -1.2), rule("b2", -0.9)])]);
    expect(out.map((r) => r.ruleId)).toEqual(["a2", "b1", "b2"]);
    expect(out[0]).toMatchObject({ modelId: "A", modelName: "A", costR: -2.1 });
  });

  it("leaves out rules with no cost, a gain, or a cost that shows as 0.00R", () => {
    expect(costlyRules([model("A", [rule("a", null), rule("b", 0.3), rule("c", -0.004)])])).toEqual([]);
  });

  it("agrees with the Models report on the fixture month", () => {
    const out = costlyRules(LAB_MODELS_REPORT);
    const all = LAB_MODELS_REPORT.flatMap((m) => m.rules.filter((r) => r.costR !== null && r.costR <= -0.005));
    expect(out).toHaveLength(Math.min(3, all.length));
    const worst = Math.min(...all.map((r) => r.costR!));
    if (out.length) expect(out[0]!.costR).toBe(worst);
    for (let i = 1; i < out.length; i++) expect(out[i]!.costR).toBeGreaterThanOrEqual(out[i - 1]!.costR);
  });
});
