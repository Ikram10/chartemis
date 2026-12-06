import { describe, expect, it } from "vitest";
import { classPatch, specSummary } from "./instruments-page";
import type { InstrumentRow } from "./store";

/** V1.2 P0-2/P0-3 (ui-reviewer, 6 Dec 2026): the asset class sets its usual spec; the summary reads plainly. */

const eurusd: InstrumentRow = { id: "a", symbol: "EURUSD", label: "EUR/USD", assetClass: "forex", pipSize: 0.0001, pipValue: { kind: "fixed", amount: 10 }, archived: false };

describe("choosing an asset class", () => {
  it("a forex row with the defaults becomes contracts in ticks as a future", () => {
    expect(classPatch(eurusd, "future")).toEqual({ assetClass: "future", unit: "contract", stepName: "tick", sizeStep: 1, minSize: 1 });
  });

  it("a row still on its old class's spec follows the new class", () => {
    const es = { ...eurusd, assetClass: "future" as const, unit: "contract" as const, stepName: "tick" as const, sizeStep: 1, minSize: 1 };
    expect(classPatch(es, "stock")).toEqual({ assetClass: "stock", unit: "share", stepName: "point", sizeStep: 1, minSize: 1 });
  });

  it("a spec you set yourself is kept", () => {
    const own = { ...eurusd, unit: "contract" as const, sizeStep: 5, minSize: 5 };
    expect(classPatch(own, "future")).toEqual({ assetClass: "future" });
  });
});

describe("the closed summary", () => {
  it("reads plainly for a forex pair and for a future with costs", () => {
    expect(specSummary(eurusd)).toBe("Sized in lots (0.01 steps) · priced in pips · USD · no costs");
    const es = { ...eurusd, assetClass: "future" as const, unit: "contract" as const, stepName: "tick" as const, sizeStep: 1, minSize: 2, costs: { commissionPerUnit: 4.5, feePerTrade: 1 } };
    expect(specSummary(es)).toBe("Sized in whole contracts, at least 2 · priced in ticks · USD · USD 4.5 per contract round turn, USD 1 a trade");
  });
});
