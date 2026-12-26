import { describe, expect, it } from "vitest";
import { SAMPLE_LINES, SAMPLE_REQUEST, sampleAnswer } from "./debrief-sample";

describe("the debrief sample", () => {
  it("passes the same checks as a real answer, with nothing dropped", () => {
    const got = sampleAnswer(SAMPLE_REQUEST, SAMPLE_LINES);
    expect(got).toMatchObject({ ok: true, suggestions: { emotion: "Impatient", unsaid: [] } });
    if (!got?.ok) return;
    expect(got.suggestions.missed).toHaveLength(2);
    expect(got.suggestions.tagIds).toHaveLength(4);
  });
  it("answers only its own lines", () => expect(sampleAnswer(SAMPLE_REQUEST, "something else")).toBeNull());
});
