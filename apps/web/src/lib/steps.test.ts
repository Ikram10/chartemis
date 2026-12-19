import { describe, expect, it } from "vitest";
import { listWords, mixedStepsReason, mixedUnitsReason, pageSteps, unitWords } from "./steps";
import { grossStepsLabel, shownMode, unitIn } from "./view-mode";

describe("a page's price steps (V1.2 P2-a)", () => {
  it("one step when every trade shares it; pips with no trades or no step known", () => {
    expect(pageSteps([])).toMatchObject({ step: "pip", mixed: [], sizeUnit: "lot" });
    expect(pageSteps([{ stepName: "tick" }, { stepName: "tick" }])).toMatchObject({ step: "tick", mixed: [] });
    expect(pageSteps([{}, { stepName: "pip" }, { stepName: null }])).toMatchObject({ step: "pip", mixed: [] });
  });

  it("a mix has no step and names its steps in a fixed order", () => {
    const s = pageSteps([{ stepName: "point" }, {}, { stepName: "point" }]);
    expect(s).toMatchObject({ step: null, mixed: ["pip", "point"] });
    expect(mixedStepsReason(s)).toBe("your trades use pips and points, which aren't added together");
    expect(pageSteps([{ stepName: "point" }, { stepName: "tick" }, { stepName: "pip" }]).mixed).toEqual(["pip", "tick", "point"]);
  });

  it("sizes: one unit, or a mix named for its reason", () => {
    expect(pageSteps([{ sizeUnit: "contract" }, { sizeUnit: "contract" }])).toMatchObject({ sizeUnit: "contract", mixedUnits: [] });
    const s = pageSteps([{ sizeUnit: "contract" }, {}]);
    expect(s).toMatchObject({ sizeUnit: null, mixedUnits: ["contract", "lot"] });
    expect(mixedUnitsReason(s)).toBe("your trades use contracts and lots, which aren't added together");
  });

  it("lists words in plain English", () => {
    expect(listWords([])).toBe("");
    expect(listWords(["pips"])).toBe("pips");
    expect(listWords(["pips", "ticks", "points"])).toBe("pips, ticks and points");
    expect(unitWords(["contract", null, "lot"])).toBe("contracts and lots");
  });
});

describe("the view mode with the page's steps", () => {
  it("pips read in R when the steps mix, as money does with mixed currencies (Q93)", () => {
    expect(shownMode("pips", false, true)).toBe("r");
    expect(shownMode("pips", false, false)).toBe("pips");
    expect(shownMode("currency", true, true)).toBe("r");
    expect(shownMode("percent", false, true)).toBe("percent");
    expect(shownMode("percent", true, false, true)).toBe("r");
    expect(shownMode("privacy", true, true, true)).toBe("privacy");
    expect(shownMode("pips", true, false, true)).toBe("pips");
  });

  it("the pips unit takes the page's step words", () => {
    expect(unitIn("pips", "tick").full(12)).toBe("+12.0 ticks");
    expect(unitIn("pips", "tick").netName).toBe("gross ticks");
    expect(unitIn("pips", "pip").full(-3)).toBe("−3.0 pips");
    expect(unitIn("r", "tick").full(1)).toBe("+1.00R");
    expect(grossStepsLabel("point")).toBe("Gross points");
    expect(grossStepsLabel(null)).toBe("Gross pips");
  });
});
