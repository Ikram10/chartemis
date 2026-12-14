import { tagsForTrade, type GradeSnapshot, type TradingModel } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { GRADING_LIBRARY, LAB_SOURCE, SCOPED_LAB_SOURCE, SCOPED_SAMPLE_RULE_IDS } from "../../lab/grading-lab";
import { autoResults, createGrading, gradeView, withFreshAuto, type GradingSource } from "./engine";
import {
  HIDE_RESULTS_REVEAL_PROBLEM,
  hasOutcomeScopedRules,
  matchingOutcomeScopedRules,
  parseHideResultsCookie,
  projectHiddenGrade,
} from "./hidden-projection";

const NOW = Date.UTC(2026, 11, 13, 12, 0, 0);

const neededTagsFor = (modelId: string) =>
  tagsForTrade(GRADING_LIBRARY, modelId)
    .filter((c) => c.required)
    .map((c) => c.tags[0]!.id);

const stripTimestamp = (snap: GradeSnapshot) => ({ ...snap, gradedAt: "" });

describe("results-hidden grading preference cookie parser (H1 = A)", () => {
  it("parses chartemis_grade_hide_results reliably among multiple cookies", () => {
    expect(parseHideResultsCookie(undefined)).toBe(false);
    expect(parseHideResultsCookie("")).toBe(false);
    expect(parseHideResultsCookie("theme=midnight; chartemis_grade_hide_results=1; other=foo")).toBe(true);
    expect(parseHideResultsCookie("chartemis_grade_hide_results=0; theme=marble")).toBe(false);
    expect(parseHideResultsCookie("not_chartemis_grade_hide_results=1")).toBe(false);
  });
});

describe("snapshot equivalence: hidden mode vs revealed mode", () => {
  for (const slug of ["19-nov", "9-nov", "11-nov"] as const) {
    it(`standard SLQ (${slug}): direct hidden save produces an identical canonical GradeSnapshot`, () => {
      const hiddenStore = createGrading(LAB_SOURCE, { initialHideResults: true });
      const revealedStore = createGrading(LAB_SOURCE, { initialHideResults: false });

      const tags = neededTagsFor("slq");
      hiddenStore.getState().change(slug, (d) => ({ ...d, modelId: "slq", tagIds: tags, executionStars: 4 }));
      hiddenStore.getState().markAllMet(slug);

      revealedStore.getState().change(slug, (d) => ({ ...d, modelId: "slq", tagIds: tags, executionStars: 4 }));
      revealedStore.getState().markAllMet(slug);

      const pHidden = hiddenStore.getState().prepare(slug, NOW);
      const pRevealed = revealedStore.getState().prepare(slug, NOW);

      expect(pHidden.problems).toEqual([]);
      expect(pRevealed.problems).toEqual([]);
      expect(stripTimestamp(pHidden.grade!.snapshot!)).toEqual(stripTimestamp(pRevealed.grade!.snapshot!));
      expect(pHidden.grade!.verdict).toBe(pRevealed.grade!.verdict);
      expect(pHidden.grade!.aPlus).toBe(pRevealed.grade!.aPlus);
    });
  }

  for (const [slug, expectedOutcome, matchingId, nonMatchingIds] of [
    ["19-nov", "winner", SCOPED_SAMPLE_RULE_IDS.winner, [SCOPED_SAMPLE_RULE_IDS.loser, SCOPED_SAMPLE_RULE_IDS.breakeven]],
    ["9-nov", "loser", SCOPED_SAMPLE_RULE_IDS.loser, [SCOPED_SAMPLE_RULE_IDS.winner, SCOPED_SAMPLE_RULE_IDS.breakeven]],
    ["11-nov", "breakeven", SCOPED_SAMPLE_RULE_IDS.breakeven, [SCOPED_SAMPLE_RULE_IDS.winner, SCOPED_SAMPLE_RULE_IDS.loser]],
  ] as const) {
    it(`outcome-scoped model (${slug}, ${expectedOutcome}): hidden Phase 1 → Reveal → Phase 2 matches revealed GradeSnapshot with canonical na`, () => {
      const hiddenStore = createGrading(SCOPED_LAB_SOURCE, { initialHideResults: true });
      const revealedStore = createGrading(SCOPED_LAB_SOURCE, { initialHideResults: false });
      const tags = neededTagsFor("slq");

      // Hidden Phase 1: markAllMet marks ONLY `always` rules, never hidden outcome-scoped rules.
      hiddenStore.getState().change(slug, (d) => ({ ...d, modelId: "slq", tagIds: tags }));
      hiddenStore.getState().markAllMet(slug);
      expect(hiddenStore.getState().draft(slug).results[matchingId]).toBeUndefined();
      for (const id of nonMatchingIds) expect(hiddenStore.getState().draft(slug).results[id]).toBeUndefined();

      // Phase 1 projection: neutral count (3) regardless of outcome, needsRevealToFinish = true.
      const v1 = gradeView(SCOPED_LAB_SOURCE, slug, hiddenStore.getState().draft(slug));
      const proj1 = projectHiddenGrade(v1, hiddenStore.getState().draft(slug), SCOPED_LAB_SOURCE, true);
      expect(proj1.hasOutcomeRules).toBe(true);
      expect(proj1.needsRevealToFinish).toBe(true);
      expect(proj1.scoreSoFar).toBe(true);
      expect(proj1.verdict).toBe("open");
      expect(proj1.problems).toEqual([HIDE_RESULTS_REVEAL_PROBLEM]);
      expect(proj1.deferredCountsByGroup.reduce((a, b) => a + b, 0)).toBe(3);

      // Reveal → Phase 2: only the matching rule unlocks.
      hiddenStore.getState().reveal(slug);
      const unlocked = matchingOutcomeScopedRules(v1.model, v1.outcome, hiddenStore.getState().draft(slug).results);
      expect(unlocked.map((r) => r.id)).toEqual([matchingId]);
      hiddenStore.getState().markAllMet(slug);
      expect(hiddenStore.getState().draft(slug).results[matchingId]).toBe("met");

      // Revealed flow from scratch:
      revealedStore.getState().change(slug, (d) => ({ ...d, modelId: "slq", tagIds: tags }));
      revealedStore.getState().markAllMet(slug);

      const pHidden = hiddenStore.getState().prepare(slug, NOW);
      const pRevealed = revealedStore.getState().prepare(slug, NOW);

      expect(pHidden.problems).toEqual([]);
      expect(pRevealed.problems).toEqual([]);
      expect(stripTimestamp(pHidden.grade!.snapshot!)).toEqual(stripTimestamp(pRevealed.grade!.snapshot!));

      // Verify canonical `na` on non-applicable rules and `met` on the matching rule.
      const snapRules = pHidden.grade!.snapshot!.groups.flatMap((g) => g.rules);
      expect(snapRules.find((r) => r.id === matchingId)?.result).toBe("met");
      for (const id of nonMatchingIds) {
        expect(snapRules.find((r) => r.id === id)?.result).toBe("na");
      }
    });
  }
});

describe("hidden presentation projection invariants", () => {
  it("suppresses auto mistake tags from outcome-scoped rules while hidden and restores them on Reveal", () => {
    const g = createGrading(SCOPED_LAB_SOURCE, { initialHideResults: true });
    // Restored draft already has the winner-scoped rule marked Missed (triggers mistakes.pre-target-exit).
    g.getState().change("19-nov", (d) => ({
      ...d,
      modelId: "slq",
      results: { ...d.results, [SCOPED_SAMPLE_RULE_IDS.winner]: "missed" },
      reasons: { [SCOPED_SAMPLE_RULE_IDS.winner]: "Closed early on M5 pullback" },
    }));

    const draft = g.getState().draft("19-nov");
    const canonical = gradeView(SCOPED_LAB_SOURCE, "19-nov", draft);
    // Canonical still knows about the tag, while hidden projection suppresses it completely.
    expect(canonical.autoTags.map((t) => t.id)).toContain("mistakes.pre-target-exit");

    const hiddenProj = projectHiddenGrade(canonical, draft, SCOPED_LAB_SOURCE, true);
    expect(hiddenProj.autoTags.map((t) => t.id)).not.toContain("mistakes.pre-target-exit");
    expect(hiddenProj.tagIds).not.toContain("mistakes.pre-target-exit");
    // Underlying draft retains both answer and reason untouched.
    expect(g.getState().draft("19-nov").results[SCOPED_SAMPLE_RULE_IDS.winner]).toBe("missed");
    expect(g.getState().draft("19-nov").reasons[SCOPED_SAMPLE_RULE_IDS.winner]).toBe("Closed early on M5 pullback");

    // On Reveal, the tag and answer reappear immediately.
    const revealedProj = projectHiddenGrade(canonical, draft, SCOPED_LAB_SOURCE, false);
    expect(revealedProj.autoTags.map((t) => t.id)).toContain("mistakes.pre-target-exit");
    expect(revealedProj.tagIds).toContain("mistakes.pre-target-exit");
  });

  it("skips outcome-scoped auto-checks while hidden and populates them via withFreshAuto on Reveal without overwriting manual picks", () => {
    const withAutoScoped: GradingSource = {
      ...SCOPED_LAB_SOURCE,
      models: SCOPED_LAB_SOURCE.models.map((m) =>
        m.id !== "slq"
          ? m
          : {
              ...m,
              groups: m.groups.map((g) => ({
                ...g,
                rules: g.rules.map((r) =>
                  r.id === SCOPED_SAMPLE_RULE_IDS.winner || r.id === SCOPED_SAMPLE_RULE_IDS.breakeven
                    ? { ...r, autoCheck: "stop" as const }
                    : r,
                ),
              })),
            },
      ),
    };

    const g = createGrading(withAutoScoped, { initialHideResults: true });
    // While hidden, winner-scoped auto-check is NOT populated in draft.
    const initialDraft = g.getState().draft("19-nov");
    expect(initialDraft.results[SCOPED_SAMPLE_RULE_IDS.winner]).toBeUndefined();
    expect(autoResults(withAutoScoped, "19-nov", { ...initialDraft, results: {} }, { hidden: true })[SCOPED_SAMPLE_RULE_IDS.winner]).toBeUndefined();

    // Persist a manual edit on an always rule, then reveal: winner auto-check fills without touching manual picks.
    g.getState().change("19-nov", (d) => ({ ...d, emotion: "Calm" }));
    g.getState().reveal("19-nov");
    expect(g.getState().draft("19-nov").results[SCOPED_SAMPLE_RULE_IDS.winner]).toBe("met");

    // If a restored draft already had a manual answer on the scoped rule, withFreshAuto preserves it.
    const restored = { ...initialDraft, results: { ...initialDraft.results, [SCOPED_SAMPLE_RULE_IDS.winner]: "missed" as const } };
    const afterReveal = withFreshAuto(withAutoScoped, "19-nov", restored, restored, { beforeHidden: true, afterHidden: false });
    expect(afterReveal.results[SCOPED_SAMPLE_RULE_IDS.winner]).toBe("missed");
  });

  it("handles zero matching outcome-scoped rules on Reveal honestly (ready only when canonical problems are empty)", () => {
    const winnerOnlyModels: readonly TradingModel[] = SCOPED_LAB_SOURCE.models.map((m) =>
      m.id !== "slq"
        ? m
        : {
            ...m,
            groups: m.groups.map((g) => ({
              ...g,
              rules: g.rules.filter(
                (r) => r.id !== SCOPED_SAMPLE_RULE_IDS.loser && r.id !== SCOPED_SAMPLE_RULE_IDS.breakeven,
              ),
            })),
          },
    );
    const src: GradingSource = { ...SCOPED_LAB_SOURCE, models: winnerOnlyModels };
    const g = createGrading(src, { initialHideResults: true });
    // On losing trade 9-nov: while hidden, still requires Reveal (zero leak that 0 rules match).
    g.getState().change("9-nov", (d) => ({ ...d, modelId: "slq" }));
    g.getState().markAllMet("9-nov");
    const vIncomplete = gradeView(src, "9-nov", g.getState().draft("9-nov"));
    expect(hasOutcomeScopedRules(vIncomplete.model)).toBe(true);
    const hiddenBeforeTags = projectHiddenGrade(vIncomplete, g.getState().draft("9-nov"), src, true);
    expect(hiddenBeforeTags.needsRevealToFinish).toBe(false);
    expect(hiddenBeforeTags.problems[0]).toMatch(/Setups:/);

    // Reveal with required tags still missing: 0 rules match, and canonical problems is STILL non-empty (not ready to save).
    expect(matchingOutcomeScopedRules(vIncomplete.model, vIncomplete.outcome, g.getState().draft("9-nov").results)).toEqual([]);
    expect(vIncomplete.problems.length).toBeGreaterThan(0);

    // Add required tags: while hidden, needsRevealToFinish = true; after Reveal, 0 rules match and canonical problems = [].
    g.getState().change("9-nov", (d) => ({ ...d, tagIds: neededTagsFor("slq") }));
    const vComplete = gradeView(src, "9-nov", g.getState().draft("9-nov"));
    expect(projectHiddenGrade(vComplete, g.getState().draft("9-nov"), src, true).needsRevealToFinish).toBe(true);
    expect(matchingOutcomeScopedRules(vComplete.model, vComplete.outcome, g.getState().draft("9-nov").results)).toEqual([]);
    expect(vComplete.problems).toEqual([]);
  });

  it("missing stop (12-oct) stays blocked until a valid stop is typed without leaking R in hidden projection", () => {
    const g = createGrading(LAB_SOURCE, { initialHideResults: true });
    g.getState().change("12-oct", (d) => ({ ...d, modelId: "slq", tagIds: neededTagsFor("slq") }));
    g.getState().markAllMet("12-oct");

    const beforeStop = gradeView(LAB_SOURCE, "12-oct", g.getState().draft("12-oct"));
    const projBefore = projectHiddenGrade(beforeStop, g.getState().draft("12-oct"), LAB_SOURCE, true);
    expect(beforeStop.outcome).toBeNull();
    expect(projBefore.problems[0]).toMatch(/Set the stop/);
    expect(projBefore.verdict).toBe("open");

    g.getState().change("12-oct", (d) => ({ ...d, stopText: "1.11979" }));
    const afterStop = gradeView(LAB_SOURCE, "12-oct", g.getState().draft("12-oct"));
    const projAfter = projectHiddenGrade(afterStop, g.getState().draft("12-oct"), LAB_SOURCE, true);
    expect(afterStop.r.kind).toBe("ok");
    expect(projAfter.problems).toEqual([]);
    expect(projAfter.verdict).toBe("ok");
  });
});
