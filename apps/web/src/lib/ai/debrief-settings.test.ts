import { describe, expect, it } from "vitest";
import { DEBRIEF_DEFAULTS, parseDebriefSettings } from "./debrief-settings";

describe("parseDebriefSettings", () => {
  it("is off until turned on", () => {
    for (const raw of [null, "", "nope", "[]", "{}"]) expect(parseDebriefSettings(raw)).toEqual(DEBRIEF_DEFAULTS);
    expect(DEBRIEF_DEFAULTS.on).toBe(false);
  });
  it("keeps what was stored and ignores wrong types", () => {
    expect(parseDebriefSettings(JSON.stringify({ on: true, model: "qwen3:8b", address: 4 }))).toEqual({ ...DEBRIEF_DEFAULTS, on: true, model: "qwen3:8b" });
    expect(parseDebriefSettings(JSON.stringify({ on: "yes" })).on).toBe(false);
  });
});
