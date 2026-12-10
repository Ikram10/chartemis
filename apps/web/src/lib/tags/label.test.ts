import { describe, expect, it } from "vitest";
import { tagLabel } from "./label";

describe("tagLabel", () => {
  it("reads a lower-case tag in sentence case, acronyms and places kept", () => {
    expect(tagLabel("slq london sweep asia")).toBe("SLQ London sweep Asia");
    expect(tagLabel("ny continuation from london")).toBe("NY continuation from London");
    expect(tagLabel("no dxy confirmation")).toBe("No DXY confirmation");
    expect(tagLabel("pre-target exit")).toBe("Pre-target exit");
    expect(tagLabel("new york")).toBe("New York");
    expect(tagLabel("new high")).toBe("New high");
    expect(tagLabel("smc 2.0 m5 liquidation")).toBe("SMC 2.0 M5 liquidation");
    expect(tagLabel("7 - 8am")).toBe("7 - 8am");
  });

  it("drops the model's name from the front where the model is known", () => {
    expect(tagLabel("slq london sweep asia", "SLQ")).toBe("London sweep Asia");
    expect(tagLabel("smc 2.0 m5 liquidation", "SMC 2.0")).toBe("M5 liquidation");
    expect(tagLabel("pro trend", "SLQ")).toBe("Pro trend");
    // Nothing would be left: keep the whole tag.
    expect(tagLabel("slq", "SLQ")).toBe("SLQ");
  });

  it("leaves a tag typed with capitals as typed", () => {
    expect(tagLabel("Asia Range Break")).toBe("Asia Range Break");
  });
});
