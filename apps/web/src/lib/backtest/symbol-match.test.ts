import { describe, expect, it } from "vitest";
import { matchInstrumentSymbol } from "./symbol-match";

describe("matchInstrumentSymbol (V1.2 P2: the session's pair from your instruments)", () => {
  const list = [{ symbol: "EURUSD" }, { symbol: "USDCAD" }, { symbol: "US30" }];
  it.each([
    ["EURUSD", "EURUSD"],
    ["eurusd", "EURUSD"],
    ["EUR/USD", "EURUSD"],
    ["eur-usd ", "EURUSD"],
    ["us30", "US30"],
    ["EURUSD.raw", "EURUSD"],
    ["eurusd.r ", "EURUSD"],
  ])("%s reads as %s", (v, want) => expect(matchInstrumentSymbol(v, list)).toBe(want));
  it("is null for an unknown, blank or ambiguous value", () => {
    expect(matchInstrumentSymbol("GBPUSD", list)).toBeNull();
    expect(matchInstrumentSymbol("", list)).toBeNull();
    expect(matchInstrumentSymbol("/", list)).toBeNull();
    expect(matchInstrumentSymbol("eurusd", [{ symbol: "EURUSD" }, { symbol: "EUR/USD" }])).toBeNull();
  });
});
