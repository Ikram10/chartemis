import { describe, expect, it } from "vitest";
import { EMPTY_FORM } from "@/components/entry/entry-context";
import { MAX_FILLS, parseTradeForm } from "./input";

const ID = "00000000-0000-4000-8000-000000000001";
const FORM = {
  ...EMPTY_FORM,
  accountId: ID,
  pair: ID,
  model: ID,
  discretionary: false,
  stop: 1.08525,
  target: 1.08225,
  fills: [
    { time: "2026-11-19T08:42", side: "Sell", price: 1.08425, lots: 10, commission: 25, fee: 0 },
    { time: "2026-11-19T09:57", side: "Buy", price: 1.08225, lots: 10, commission: 25, fee: 0 },
  ],
};

describe("parseTradeForm (Add trade's input, rebuilt on the server)", () => {
  it("reads a well-formed form back as it was", () => {
    expect(parseTradeForm(JSON.parse(JSON.stringify(FORM)))).toEqual({ ...FORM, backtestSessionId: null, fills: FORM.fills.map((f) => ({ ...f, swap: 0 })) });
    // A backtest session id (Q181) is read as a uuid, or refused.
    expect(parseTradeForm({ ...FORM, backtestSessionId: ID })?.backtestSessionId).toBe(ID);
    expect(parseTradeForm({ ...FORM, backtestSessionId: "not-a-uuid" })).toBeNull();
    const swapped = { ...FORM, fills: [FORM.fills[0], { ...FORM.fills[1], swap: -6 }] };
    expect(parseTradeForm(swapped)?.fills[1]).toMatchObject({ swap: -6 });
    expect(parseTradeForm({ ...FORM, fills: [{ ...FORM.fills[0], swap: "1" }] })).toBeNull();
    expect(parseTradeForm({ ...FORM, fills: [{ ...FORM.fills[0], swap: null }] })).toBeNull();
    expect(parseTradeForm({ ...FORM, fills: [{ ...FORM.fills[0], swap: 1e12 }] })).toBeNull();
  });

  it("keeps half-typed numbers as null and an empty model for a discretionary trade", () => {
    const half = { ...FORM, model: null, discretionary: true, stop: null, fills: [{ ...FORM.fills[0], price: null, lots: null }] };
    expect(parseTradeForm(half)).toMatchObject({ model: null, discretionary: true, stop: null, fills: [{ price: null, lots: null }] });
  });

  it("refuses anything not the right shape", () => {
    const bad: unknown[] = [
      null,
      "form",
      { ...FORM, pair: "EUR/USD" },
      { ...FORM, accountId: "not-an-id" },
      { ...FORM, stop: "1.08" },
      { ...FORM, stop: Number.NaN },
      { ...FORM, noStop: "yes" },
      { ...FORM, fills: [{ ...FORM.fills[0], side: "Long" }] },
      { ...FORM, fills: [{ ...FORM.fills[0], time: "2026-11-19\n08:42" }] },
      { ...FORM, fills: [{ ...FORM.fills[0], commission: null }] },
      { ...FORM, fills: Array.from({ length: MAX_FILLS + 1 }, () => FORM.fills[0]) },
      { ...FORM, planned: null },
      { ...FORM, setup: "x".repeat(81) },
    ];
    for (const b of bad) expect(parseTradeForm(b), JSON.stringify(b).slice(0, 60)).toBeNull();
  });
});
