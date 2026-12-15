import { describe, expect, it } from "vitest";
import type { AnalyticsTrade, GradeSnapshot } from "@chartemis/core";
import type { GradedItem } from "@/lib/grading/figures";
import { LAB_EVIDENCE_GRADES, LAB_MODELS_REPORT, labEvidenceTrades, labTagReport } from "@/lab/reports-figures";
import { evidenceParam, mistakeEvidence, missedRuleIdsOf, parseEvidenceParam, ruleEvidence } from "./evidence";

/* ------------------------------------------------------------ Fixture month ------------------------------------------------------------ */

describe("evidence equals the figure it explains (fixture month)", () => {
  const trades = labEvidenceTrades({});

  it("every rule cost on Reports → Models and rules, rule by rule", () => {
    let checked = 0;
    for (const m of LAB_MODELS_REPORT)
      for (const r of m.rules) {
        const e = ruleEvidence(trades, LAB_EVIDENCE_GRADES, r.id, "mistakes");
        expect(e.subject.withR, r.id).toBe(r.missed);
        expect(e.baseline?.withR ?? 0, r.id).toBe(r.kept);
        if (r.costR === null) expect(e.costR, r.id).toBeNull();
        else expect(e.costR, r.id).toBeCloseTo(r.costR, 10);
        checked++;
      }
    expect(checked).toBeGreaterThan(20);
    // The fixture month has misses on 2, 3, 11 and 16 Nov: some rules carry a cost.
    expect(LAB_MODELS_REPORT.flatMap((m) => m.rules).filter((r) => r.costR !== null).length).toBeGreaterThan(0);
  });

  it("every mistake cost on Reports → Tags → Mistakes, tag by tag", () => {
    const report = labTagReport("mistakes")!;
    const rows = report.rows.filter((r) => !r.none);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const e = mistakeEvidence(trades, LAB_EVIDENCE_GRADES, "mistakes", row.value);
      expect(e.baseline?.withR, row.value).toBe(report.cleanTrades);
      expect(e.baseline?.avgR, row.value).toBeCloseTo(report.cleanAvgR!, 10);
      expect(e.subject.withR + e.noR, row.value).toBe(row.trades);
      if (row.costR === undefined) expect(e.costR, row.value).toBeNull();
      else expect(e.costR, row.value).toBeCloseTo(row.costR, 10);
    }
  });

  it("lists the rule's missed trades newest first, with R as graded", () => {
    const rule = LAB_MODELS_REPORT.flatMap((m) => m.rules).find((r) => r.missed > 0)!;
    const e = ruleEvidence(trades, LAB_EVIDENCE_GRADES, rule.id, "mistakes");
    expect(e.rows.length).toBe(rule.missed + e.noR);
    for (const row of e.rows) expect(row.r).toBe(LAB_EVIDENCE_GRADES.get(row.id)!.snapshot.r);
    const days = e.rows.map((r) => r.day);
    expect([...days].sort().reverse()).toEqual(days);
  });

  it("narrows with the header's filters exactly as the figure does", () => {
    const all = mistakeEvidence(trades, LAB_EVIDENCE_GRADES, "mistakes", labTagReport("mistakes")!.rows[0]!.value);
    const short = mistakeEvidence(labEvidenceTrades({ side: "short" }), LAB_EVIDENCE_GRADES, "mistakes", labTagReport("mistakes")!.rows[0]!.value);
    expect(short.rows.every((r) => r.direction === "short")).toBe(true);
    expect(short.rows.length).toBeLessThanOrEqual(all.rows.length);
  });
});

/* ------------------------------------------------------------ Hand-made cases ------------------------------------------------------------ */

let n = 0;
function trade(day: string, r: number | null, extra: Partial<AnalyticsTrade> = {}): AnalyticsTrade {
  const at = new Date(`${day}T10:00:00Z`);
  return {
    id: `t${++n}`,
    r,
    risk: r === null ? null : 100,
    net: (r ?? 0) * 100,
    gross: (r ?? 0) * 100,
    commission: 0,
    swap: 0,
    lots: 1,
    pips: 0,
    direction: "long",
    openedAt: at,
    closedAt: at,
    symbol: "EUR/USD",
    day,
    opened: { day, weekday: 0, hour: 10, minute: 0 },
    model: "m1",
    discretionary: false,
    session: null,
    window: null,
    tags: [],
    graded: true,
    ruleBreak: false,
    hardRuleMissed: false,
    aPlus: false,
    ...extra,
  };
}

function grade(r: number | null, results: Record<string, "met" | "missed" | "na">, discretionary = false, text: Record<string, string> = {}): GradedItem {
  return {
    snapshot: {
      model: { id: "m1" },
      r,
      gradedAt: "2026-11-30T00:00:00Z",
      discretionary,
      groups: [{ id: "g1", title: "Entry", graded: true, rules: Object.entries(results).map(([id, result]) => ({ id, text: text[id] ?? `Rule ${id}`, kind: "check", result })) }],
    } as unknown as GradedItem["snapshot"],
  };
}

describe("ruleEvidence", () => {
  it("costs (missed avg − kept avg) × missed on R as graded, counts no-R trades apart and names the weaker group", () => {
    const a = trade("2026-11-02", -1, { tags: [{ category: "mistakes", value: "market chased" }] });
    const b = trade("2026-11-03", 2);
    const c = trade("2026-11-04", 1);
    const d = trade("2026-11-05", null);
    const disc = trade("2026-11-06", -3, { discretionary: true });
    const grades = new Map([
      [a.id, grade(-1, { r1: "missed", r2: "missed" })],
      [b.id, grade(2, { r1: "met", r2: "met" })],
      [c.id, grade(1, { r1: "met", r2: "na" })],
      [d.id, grade(null, { r1: "missed" })],
      [disc.id, grade(-3, { r1: "missed" }, true)],
    ]);
    const e = ruleEvidence([a, b, c, d, disc], grades, "r1", "mistakes");
    expect(e.subject).toEqual({ withR: 1, avgR: -1, netR: -1 });
    expect(e.baseline).toEqual({ withR: 2, avgR: 1.5, netR: 3 });
    expect(e.costR).toBeCloseTo(-2.5, 10);
    expect(e.noR).toBe(1);
    expect(e.lowSample).toBe("subject");
    // Discretionary grades are left out (Q140); the no-R trade is listed, never counted.
    expect(e.rows.map((r) => r.id)).toEqual([d.id, a.id]);
    // Overlap is counts only, on the listed trades.
    expect(e.overlap).toEqual([
      { kind: "mistake", id: "market chased", label: "Market chased", count: 1 },
      { kind: "rule", id: "r2", label: "Rule r2", count: 1 },
    ]);
  });

  it("has no cost and no baseline when nothing kept the rule", () => {
    const a = trade("2026-11-02", -1);
    const e = ruleEvidence([a], new Map([[a.id, grade(-1, { r1: "missed" })]]), "r1", "mistakes");
    expect(e.baseline).toBeNull();
    expect(e.costR).toBeNull();
    expect(e.lowSample).toBe("baseline");
  });

  it("is not low sample with 10 or more a side", () => {
    const ts = Array.from({ length: 20 }, (_, i) => trade(`2026-11-${String(i + 1).padStart(2, "0")}`, i % 2 ? 1 : -1));
    const grades = new Map(ts.map((t, i) => [t.id, grade(t.r, { r1: i % 2 ? "met" : "missed" })]));
    expect(ruleEvidence(ts, grades, "r1", "mistakes").lowSample).toBeNull();
  });
});

describe("mistakeEvidence", () => {
  it("measures against clean graded trades (Q154) and lists overlapping tags and missed rules", () => {
    const m = (v: string) => ({ category: "mistakes", value: v });
    const a = trade("2026-11-02", -1, { tags: [m("market chased"), m("pre-target exit")] });
    const b = trade("2026-11-03", 0.5, { tags: [m("market chased")] });
    const c = trade("2026-11-04", null, { tags: [m("market chased")] });
    const clean = trade("2026-11-05", 2);
    const broke = trade("2026-11-06", 3, { ruleBreak: true });
    const ungraded = trade("2026-11-07", 5, { graded: false });
    const grades = new Map([[a.id, grade(-1, { r1: "missed" }, false, { r1: "Entry inside the window" })]]);
    const e = mistakeEvidence([a, b, c, clean, broke, ungraded], grades, "mistakes", "market chased");
    expect(e.baseline).toEqual({ withR: 1, avgR: 2, netR: 2 });
    expect(e.subject).toEqual({ withR: 2, avgR: -0.25, netR: -0.5 });
    expect(e.costR).toBeCloseTo(-0.5 - 2 * 2, 10);
    expect(e.noR).toBe(1);
    expect(e.rows.map((r) => r.id)).toEqual([c.id, b.id, a.id]);
    expect(e.overlap).toEqual([
      { kind: "mistake", id: "pre-target exit", label: "Pre-target exit", count: 1 },
      { kind: "rule", id: "r1", label: "Entry inside the window", count: 1 },
    ]);
  });

  it("has no baseline with no clean trade", () => {
    const a = trade("2026-11-02", -1, { tags: [{ category: "mistakes", value: "x" }] });
    const e = mistakeEvidence([a], new Map(), "mistakes", "x");
    expect(e.baseline).toBeNull();
    expect(e.costR).toBeNull();
  });
});

describe("helpers", () => {
  it("reads missed rule ids from a snapshot", () => {
    expect(missedRuleIdsOf(grade(1, { a: "met", b: "missed", c: "na", d: "missed" }).snapshot as unknown as GradeSnapshot)).toEqual(["b", "d"]);
    // A discretionary grade counts no rule as missed (Q140), so the filter lists the sheet's trades exactly.
    expect(missedRuleIdsOf(grade(1, { b: "missed" }, true).snapshot as unknown as GradeSnapshot)).toEqual([]);
  });

  it("round-trips the evidence param and refuses anything else", () => {
    expect(parseEvidenceParam(evidenceParam({ kind: "tag", id: "mistakes:market chased" }))).toEqual({ kind: "tag", id: "mistakes:market chased" });
    expect(parseEvidenceParam("rule:abc")).toEqual({ kind: "rule", id: "abc" });
    for (const bad of [null, undefined, "", "rule:", ":x", "model:x", "rule"]) expect(parseEvidenceParam(bad)).toBeNull();
  });
});
