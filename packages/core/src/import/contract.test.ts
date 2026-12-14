import { describe, expect, it } from "vitest";
import { checkContractMovement, type ContractExample } from "./contract";

// Synthetic trader inputs, never used to populate an instrument.
const fx = {
  id: "fx", label: "FX example", symbol: "EURUSD", pipSize: 0.0001,
  pipValue: { kind: "fixed", amount: 10, currency: "USD" }, sizeStep: 0.01, minSize: 0.01,
} as const;
const example: ContractExample = {
  instrument: fx, accountCurrency: "USD", direction: "long", entry: 1.1, exit: 1.101, size: 0.25, expectedGross: 25,
};

describe("broker contract movement (#178)", () => {
  it("checks fractional FX lots against a known gross amount", () => {
    expect(checkContractMovement(example)).toEqual({ kind: "match", gross: 25 });
    expect(checkContractMovement({ ...example, expectedGross: 24.99 })).toEqual({ kind: "mismatch", gross: 25 });
  });

  it("compares a half-cent consistently despite cancellation in the price difference", () => {
    const instrument = { ...fx, sizeStep: 0.001, minSize: 0.001 };
    const small = { ...example, instrument, size: 0.025, exit: 1.10001, expectedGross: 0.025 };
    expect(checkContractMovement(small)).toEqual({ kind: "match", gross: 0.03 });
    expect(checkContractMovement({ ...small, exit: 1.10000999 }).kind).toBe("mismatch");
    expect(checkContractMovement({ ...small, exit: small.entry }).kind).toBe("invalid");
  });

  it("uses exit price for quote-divided movement", () => {
    const instrument = { ...fx, symbol: "USDCAD", pipValue: { ...fx.pipValue, kind: "quoteDivided" as const } };
    expect(checkContractMovement({ ...example, instrument, entry: 1.24, exit: 1.25, expectedGross: 200 })).toEqual({ kind: "match", gross: 200 });
  });

  it("checks short index futures in ticks with a supplied account conversion", () => {
    const instrument = { ...fx, symbol: "ES", pipSize: 0.25, pipValue: { ...fx.pipValue, amount: 12.5 }, sizeStep: 1, minSize: 1 };
    const trade = { ...example, instrument, entry: 6000, exit: 6001, size: 2, direction: "short" as const,
      accountCurrency: "GBP", rates: { USD: 0.79 }, expectedGross: -79 };
    expect(checkContractMovement(trade)).toEqual({ kind: "match", gross: -79 });
    expect(checkContractMovement({ ...trade, size: 1.5 }).kind).toBe("invalid");
  });

  it("uses the supplied gold CFD value and size increment", () => {
    const instrument = { ...fx, symbol: "XAUUSD", pipSize: 0.01, pipValue: { ...fx.pipValue, amount: 1 }, sizeStep: 0.05, minSize: 0.1 };
    const gold = { ...example, instrument, entry: 2300, exit: 2301.5, size: 0.15, expectedGross: 22.5 };
    expect(checkContractMovement(gold)).toEqual({ kind: "match", gross: 22.5 });
    for (const size of [0.05, 0.11, NaN, Infinity, 0]) expect(checkContractMovement({ ...gold, size }).kind).toBe("invalid");
  });

  it.each<Record<string, number>>([{}, { GBP: 1.25 }, { USD: 0 }, { USD: -1 }, { USD: NaN }])("does not guess missing conversion %o", (rates) => {
    expect(checkContractMovement({ ...example, accountCurrency: "GBP", rates })).toEqual({ kind: "missing-conversion" });
  });

  it("requires explicit, valid contract details", () => {
    for (const instrument of [
      { ...fx, pipSize: 0 }, { ...fx, pipValue: { kind: "fixed" as const, amount: 1 } },
      { ...fx, pipValue: { ...fx.pipValue, amount: Infinity } }, { ...fx, sizeStep: undefined }, { ...fx, minSize: undefined },
    ]) expect(checkContractMovement({ ...example, instrument }).kind).toBe("invalid");
  });
});
