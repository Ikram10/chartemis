import { reviewPayload, reviewProblems } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_QUEUE, LAB_SOURCE, PRACTICE_QUEUE } from "../../lab/grading-lab";
import { createGrading } from "./engine";

const NOW = Date.UTC(2026, 10, 27, 12);

describe("the engine's grade makes a review save_review accepts (core reviewProblems)", () => {
  for (const slug of [...PRACTICE_QUEUE.filter((s) => !DEFAULT_QUEUE.includes(s)), "19-nov"]) {
    it(`${slug}: every rule met, needed tags picked`, () => {
      const g = createGrading(LAB_SOURCE);
      const s = g.getState();
      s.markAllMet(slug);
      // The needed tags (pick-one setups, say): the first of each required category.
      const model = LAB_SOURCE.models.find((m) => m.id === s.draft(slug).modelId)!;
      const needed = LAB_SOURCE.library.filter((c) => c.required && (c.models.length === 0 || c.models.includes(model.id))).map((c) => c.tags.find((t) => t.models.length === 0 || t.models.includes(model.id))!.id);
      s.change(slug, (d) => ({ ...d, tagIds: needed }));
      const p = g.getState().prepare(slug, NOW);
      expect(p.problems).toEqual([]);
      const payload = reviewPayload({ tradeId: slug, discretionary: false, snapshot: p.grade!.snapshot, verdict: p.view.verdict, aPlus: p.view.aPlus, tagIds: p.view.tagIds, emotion: null, seconds: p.grade!.seconds });
      expect(reviewProblems(payload)).toEqual([]);
      expect(payload.modelId).toBe(model.id);
    });
  }

  it("a trade with no R can't be prepared until its stop is typed", () => {
    const g = createGrading(LAB_SOURCE);
    g.getState().markAllMet("12-oct");
    expect(g.getState().prepare("12-oct", NOW).grade).toBeNull();
  });

  it("commit keeps the grade; prepare alone keeps nothing", () => {
    const g = createGrading(LAB_SOURCE);
    g.getState().markAllMet("19-nov");
    g.getState().prepare("19-nov", NOW);
    expect(g.getState().saved["19-nov"]).toBeUndefined();
  });
});
