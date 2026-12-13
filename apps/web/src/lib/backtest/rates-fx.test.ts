import { describe, expect, it } from "vitest";
import { ratesOfTradeFx } from "./rates";

describe("ratesOfTradeFx (Q115 reopened, 0039)", () => {
  it("reads a stored ECB rate as one currency's rate", () => {
    expect(ratesOfTradeFx({ from: "USD", rate: 0.79, date: "2026-12-11", source: "ecb" })).toEqual({ USD: 0.79 });
  });
  it("reads anything else as no rates, never a guess", () => {
    for (const v of [null, undefined, [], "USD", { from: "usd", rate: 0.79 }, { from: "USD", rate: 0 }, { from: "USD", rate: "0.79" }, { from: "USD", rate: Number.NaN }]) {
      expect(ratesOfTradeFx(v)).toEqual({});
    }
  });
});
