import { describe, expect, it } from "vitest";
import { pairLabel, rangeLabel, sideLabel } from "./format";

describe("display labels", () => {
  it("writes a six-letter FX symbol as a pair", () => {
    expect(pairLabel("EURUSD")).toBe("EUR/USD");
    expect(pairLabel("EUR/USD")).toBe("EUR/USD");
    expect(pairLabel("US30")).toBe("US30");
    expect(pairLabel("XAUUSD")).toBe("XAU/USD");
  });
  it("writes a side in sentence case", () => {
    expect(sideLabel("short")).toBe("Short");
    expect(sideLabel("LONG")).toBe("Long");
  });
  it("writes ranges with an en dash", () => {
    expect(rangeLabel("7 - 8am")).toBe("7–8am");
    expect(rangeLabel("12 - 1pm")).toBe("12–1pm");
    expect(rangeLabel("london")).toBe("london");
  });
});
