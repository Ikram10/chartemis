import { NO_OUTCOME, tagsForTrade, type GradeSnapshot } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { applyPreset, createGrading, startingModel, DEFAULT_QUEUE, gradeView, GRADING_LIBRARY, GRADING_MODELS, nextInQueue, PRACTICE_QUEUE, tradeFor } from "./grading-lab";
import { fixtureGrade, gradedTrades } from "./next-models-data";

const NOW = Date.UTC(2026, 10, 19, 12, 0, 0);
/** The two pick-one Setups categories an SLQ trade needs (playbook §8): its setup and its trend side. */
const SLQ_SETUP_TAGS = ["setups.slq-frankfurt-sweep-asia", "slq-trend.pro-trend"];
const slqModel = () => GRADING_MODELS.find((m) => m.id === "slq")!;

describe("the grading queue", () => {
  it("holds the unreviewed trade and the No stop trade; practice adds the 11 reviewed November trades", () => {
    expect(DEFAULT_QUEUE).toEqual(["19-nov", "12-oct"]);
    expect(PRACTICE_QUEUE).toHaveLength(13);
    expect(PRACTICE_QUEUE.filter((s) => tradeFor(s)!.grades !== null && !tradeFor(s)!.outsideMonth)).toHaveLength(11);
  });
  it("moves on to the next trade still to grade, and ends when all are graded", () => {
    expect(nextInQueue(DEFAULT_QUEUE, {}, "19-nov")).toBe("12-oct");
    expect(nextInQueue(DEFAULT_QUEUE, { "12-oct": 1 }, "19-nov")).toBeNull();
    expect(nextInQueue(DEFAULT_QUEUE, {})).toBe("19-nov");
  });
});

describe("grading 19 Nov", () => {
  it("starts on the model logged on the trade, and saving needs every rule decided", () => {
    const g = createGrading();
    const s = g.getState();
    expect(startingModel("19-nov")).toEqual({ id: "slq", source: "logged" });
    expect(s.draft("19-nov").modelId).toBe("slq");
    s.change("19-nov", (d) => ({ ...d, modelId: "slq" }));
    expect(s.save("19-nov", NOW).some((p) => /rules still to grade/.test(p))).toBe(true);
    expect(g.getState().saved["19-nov"]).toBeUndefined();
  });

  it("all met → within the rules and A+; a missed hard rule needs a reason and is a rule break; Undo goes back", () => {
    const g = createGrading();
    const s = g.getState();
    s.change("19-nov", (d) => ({ ...d, modelId: "slq" }));
    s.markAllMet("19-nov");
    const allMet = gradeView("19-nov", g.getState().draft("19-nov"));
    expect(allMet.verdict).toBe("ok");
    expect(allMet.aPlus).toBe(true);
    const hard = slqModel().groups.flatMap((x) => x.rules).find((r) => r.kind === "hard")!;
    s.cycle("19-nov", hard);
    const missed = gradeView("19-nov", g.getState().draft("19-nov"));
    expect(missed.verdict).toBe("rule-break");
    expect(missed.aPlus).toBe(false);
    expect(missed.problems.some((p) => p.includes("Give a reason"))).toBe(true);
    if (hard.mistakeTagId) expect(missed.autoTags.map((t) => t.id)).toContain(hard.mistakeTagId);
    expect(g.getState().undoLast("19-nov")).toBe(true);
    expect(gradeView("19-nov", g.getState().draft("19-nov")).verdict).toBe("ok");
  });

  it("discretionary reads Discretionary, never Rule break, and flags risk above the discretion cap", () => {
    const g = createGrading();
    const s = g.getState();
    s.change("19-nov", (d) => ({ ...d, modelId: "slq" }));
    s.change("19-nov", (d) => applyPreset("19-nov", d, "rule-break"));
    s.change("19-nov", (d) => ({ ...d, discretionary: true }));
    const v = gradeView("19-nov", g.getState().draft("19-nov"));
    expect(v.verdict).toBe("discretionary");
    expect(v.capPct).toBe(0.5);
    expect(v.overCap).toBe(true);
    expect(v.aPlus).toBe(false);
  });
});

describe("12 Oct: no stop, no R", () => {
  it("rules that depend on the result wait for the stop, and it can't be saved until then", () => {
    const g = createGrading();
    const s = g.getState();
    s.change("12-oct", (d) => ({ ...d, modelId: "slq" }));
    s.markAllMet("12-oct");
    const v = gradeView("12-oct", g.getState().draft("12-oct"));
    expect(v.outcome).toBeNull();
    expect(v.problems).toContain(NO_OUTCOME);
    // No R, no verdict: nothing is assumed about the result.
    expect(v.verdict).toBe("open");
  });
  it("can't be saved with no R even as Discretionary with no model", () => {
    const g = createGrading();
    g.getState().change("12-oct", (d) => ({ ...d, modelId: null, discretionary: true }));
    expect(g.getState().save("12-oct", NOW)).toContain(NO_OUTCOME);
    expect(g.getState().saved["12-oct"]).toBeUndefined();
  });
  it("with a valid stop typed, R and the outcome come from core; the data-quality flag still withholds A+", () => {
    const g = createGrading();
    const s = g.getState();
    s.change("12-oct", (d) => ({ ...d, modelId: "slq", stopText: "1.11979", tagIds: SLQ_SETUP_TAGS }));
    s.markAllMet("12-oct");
    const v = gradeView("12-oct", g.getState().draft("12-oct"));
    expect(v.r.kind).toBe("ok");
    expect(v.outcome).toBe("winner");
    expect(v.dataFlag).toBe(true);
    expect(v.aPlus).toBe(false);
    expect(s.save("12-oct", NOW)).toEqual([]);
  });
  it("a stop on the wrong side gives no R", () => {
    const v = gradeView("12-oct", { ...createGrading().getState().draft("12-oct"), stopText: "1.13" });
    expect(v.r.kind).not.toBe("ok");
    expect(v.outcome).toBeNull();
  });
});

describe("practice gives the fixture grades", () => {
  it("each reviewed trade, graded as its review, saves exactly the fixture snapshot; A+ on the same seven days", () => {
    const aPlusDays: string[] = [];
    for (const key of ["slq", "smc", "smc-2-0"] as const)
      for (const { trade, snapshot } of gradedTrades(key)) {
        const g = createGrading();
        g.getState().startPractice();
        const slug = trade.day.toLowerCase().replace(" ", "-");
        expect(g.getState().draft(slug).modelId, slug).toBe(key);
        const model = GRADING_MODELS.find((m) => m.id === key)!;
        const results = fixtureGrade(trade, model);
        const reasons = Object.fromEntries(Object.entries(results).filter(([, r]) => r === "missed").map(([id]) => [id, "As reviewed."]));
        const needed = tagsForTrade(GRADING_LIBRARY, key).filter((c) => c.required).map((c) => c.tags[0]!.id);
        g.getState().change(slug, (d) => ({ ...d, results, reasons, tagIds: needed }));
        const v = gradeView(slug, g.getState().draft(slug));
        if (v.aPlus) aPlusDays.push(trade.day);
        expect(g.getState().save(slug, NOW), slug).toEqual([]);
        const mine = g.getState().saved[slug]!.snapshot!;
        const strip = (x: GradeSnapshot) => ({ ...x, gradedAt: "", riskCapPct: null, groups: x.groups.map((gr) => ({ ...gr, rules: gr.rules.map(({ reason: _r, ...rule }) => (void _r, rule)) })) });
        expect(strip(mine), slug).toEqual(strip(snapshot));
      }
    expect(aPlusDays.sort()).toEqual(["12 Nov", "13 Nov", "17 Nov", "18 Nov", "5 Nov", "6 Nov", "9 Nov"].sort());
  });
});

describe("the All graded sample", () => {
  it("grades the queue once, with real verdicts, and does nothing when grades exist", () => {
    const g = createGrading();
    g.getState().gradeSample(NOW);
    expect(Object.keys(g.getState().saved).sort()).toEqual(["12-oct", "19-nov"]);
    expect(g.getState().sample).toBe(true);
    expect(g.getState().saved["19-nov"]!.verdict).toBe("ok");
  });
});
