import { describe, expect, it } from "vitest";
import type { LibraryCategory, TradingModel } from "../models";
import { DEBRIEF_MAX_CHARS, debriefRequest, readDebrief } from "./debrief";

const rule = (id: string, text: string, over: Partial<TradingModel["groups"][number]["rules"][number]> = {}) => ({ id, text, kind: "check" as const, appliesTo: "always" as const, mistakeTagId: null, archived: false, ...over });
const model: TradingModel = {
  id: "m1",
  name: "Sweep",
  description: "",
  passMark: 0.8,
  minR: 2,
  archived: false,
  groups: [
    {
      id: "g1",
      title: "Execution",
      graded: true,
      archived: false,
      rules: [
        rule("uuid-limit", "Limit order."),
        rule("uuid-dxy", "DXY closed back inside.", { kind: "hard" }),
        rule("uuid-info", "Stay calm.", { kind: "info" }),
        rule("uuid-old", "Old rule.", { archived: true }),
        rule("uuid-loser", "Stop left alone.", { appliesTo: "loser" }),
      ],
    },
  ],
};
const tag = (id: string, value: string, description?: string) => ({ id, value, description, archived: false, models: [], noModel: true });
const categories = [
  { id: "c1", label: "Setups", kind: "setups", pickOne: true, required: true, archived: false, models: [], noModel: true, tags: [tag("t-asia", "sweep asia"), tag("t-ny", "sweep london")] },
  { id: "c2", label: "Mistakes", kind: "mistakes", pickOne: false, required: false, archived: false, models: [], noModel: true, tags: [tag("t-chased", "market chased", "Market order")] },
] as unknown as readonly LibraryCategory[];

const lines = "chased it, market order at 1.0850. DXY hadn’t closed back in yet, felt fomo";
const request = debriefRequest({ model, categories });
const answer = (over: object = {}) => JSON.stringify({ note: "I chased the entry at 1.0850.", missed_rules: [{ rule: "R1", words: "market order" }], tags: ["Mistakes: market chased"], emotion: "FOMO", ...over });

describe("debriefRequest", () => {
  it("lists each gradable rule once under a short id, and never info or archived rules", () => {
    expect(request.prompt).toContain("R1 (Execution): Limit order.");
    expect(request.prompt).toContain("R2 (Execution, hard rule): DXY closed back inside.");
    expect(request.prompt).toContain("Stop left alone.");
    expect(request.prompt).not.toContain("Stay calm");
    expect(request.prompt).not.toContain("Old rule");
    expect(request.prompt).not.toContain("uuid-");
  });

  it("lists only the rules the panel can mark, so a result-dependent rule stays out while results are hidden", () => {
    expect(debriefRequest({ model, categories, ruleIds: new Set(["uuid-limit", "uuid-dxy"]) }).prompt).not.toContain("Stop left alone.");
  });

  it("makes room for a long rule list", () => {
    const long: TradingModel = { ...model, groups: [{ ...model.groups[0]!, rules: Array.from({ length: 150 }, (_, i) => rule(`r${i}`, "x".repeat(200))) }] };
    expect(request.context).toBe(8192);
    expect(debriefRequest({ model: long, categories }).context).toBeGreaterThan(8192);
  });
});

describe("readDebrief", () => {
  it("maps the answer back to your own rule and tag ids", () => {
    expect(readDebrief(answer(), request, lines)).toEqual({
      note: "I chased the entry at 1.0850.",
      missed: [{ ruleId: "uuid-limit", words: "market order" }],
      tagIds: ["t-chased"],
      emotion: "FOMO",
      unsaid: [],
    });
  });

  it("drops rules, tags and emotions that aren't in your lists", () => {
    const d = readDebrief(answer({ missed_rules: [{ rule: "R9", words: "market order" }], tags: ["Mistakes: revenge", "Setups: sweep asia"], emotion: "Furious" }), request, lines);
    expect(d).toMatchObject({ missed: [], tagIds: ["t-asia"], emotion: null });
  });

  it("drops a missed rule whose words you didn't type, and reads curly quotes and case alike", () => {
    const d = readDebrief(answer({ missed_rules: [{ rule: "R1", words: "no limit used" }, { rule: "R1", words: "" }, { rule: "R2", words: "dxy hadn't closed back in" }] }), request, lines);
    expect(d?.missed).toEqual([{ ruleId: "uuid-dxy", words: "dxy hadn't closed back in" }]);
  });

  it("matches whole words only", () => {
    expect(readDebrief(answer({ missed_rules: [{ rule: "R1", words: "arket ord" }] }), request, lines)?.missed).toEqual([]);
  });

  it("keeps the first quote when a rule is named twice", () => {
    expect(readDebrief(answer({ missed_rules: [{ rule: "R1", words: "market order" }, { rule: "R1", words: "chased it" }] }), request, lines)?.missed).toEqual([{ ruleId: "uuid-limit", words: "market order" }]);
  });

  it("names numbers in the note that you didn't type", () => {
    expect(readDebrief(answer({ note: "I risked 2% at 1.0850." }), request, lines)?.unsaid).toEqual(["2"]);
  });

  it("reads an answer wrapped in a code fence, and refuses anything unreadable", () => {
    expect(readDebrief("```json\n" + answer() + "\n```", request, lines)?.emotion).toBe("FOMO");
    for (const bad of ["", "sorry", "[]", "null", JSON.stringify({ note: "x" }), JSON.stringify({ note: 1, missed_rules: [], tags: [] })]) expect(readDebrief(bad, request, lines)).toBeNull();
  });

  it("limits what is typed", () => expect(DEBRIEF_MAX_CHARS).toBe(2000));
});
