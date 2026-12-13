import { describe, expect, it } from "vitest";
import { templateInstrument, TRADING_TEMPLATE_LONDON_NY } from "../templates/trading";
import { deriveEntry, type EntryForm } from "./entry";
import { tradePayload, tradeProblems } from "./save";

const ctx = { accountCurrency: "USD", settings: TRADING_TEMPLATE_LONDON_NY };
const ID = "00000000-0000-4000-8000-000000000001";
const FORM: EntryForm = {
  instrument: templateInstrument("EURUSD"),
  fills: [
    { time: "2026-11-19T08:42", side: "Sell", price: 1.08425, lots: 10, commission: 25, fee: 0 },
    { time: "2026-11-19T09:57", side: "Buy", price: 1.08225, lots: 10, commission: 20, fee: 5 },
  ],
  stop: 1.08525,
  target: 1.08225,
  hasModel: true,
  noStop: false,
  missed: false,
  planned: { time: "", side: "Buy", entry: null },
};
const payloadOf = (form: EntryForm, extra: { modelId?: string | null; discretionary?: boolean } = {}) =>
  tradePayload({
    id: ID,
    accountId: ID,
    instrumentId: ID,
    modelId: extra.modelId === undefined ? ID : extra.modelId,
    discretionary: extra.discretionary ?? false,
    tradeType: "live",
    form,
    derived: deriveEntry(form, { ...ctx, requireModel: extra.modelId !== null }),
    timeZone: TRADING_TEMPLATE_LONDON_NY.timeZone,
  });

describe("tradePayload (Add trade → save_trade)", () => {
  it("the 19 Nov trade: UK times as instants, fees with commission, +1.95R, and nothing to refuse", () => {
    const p = payloadOf(FORM);
    expect(p).toMatchObject({ direction: "short", tradeType: "live", rStatus: "ok", risk: expect.closeTo(1000, 6), r: expect.closeTo(1.95, 9), gross: expect.closeTo(2000, 6), net: expect.closeTo(1950, 6), session: "london", window: "8 - 9am", entry: null, openedAt: null });
    expect(p.legs).toEqual([
      { side: "sell", at: "2026-11-19T08:42:00.000Z", price: 1.08425, lots: 10, commission: 25, swap: 0 },
      { side: "buy", at: "2026-11-19T09:57:00.000Z", price: 1.08225, lots: 10, commission: 25, swap: 0 },
    ]);
    expect(tradeProblems(p)).toEqual([]);
  });

  it("V1.2 P1: the exit reason rides on the payload only when given, never on a missed trade", () => {
    const base = { id: ID, accountId: ID, instrumentId: ID, modelId: ID, discretionary: false, tradeType: "live" as const, form: FORM, derived: deriveEntry(FORM, ctx), timeZone: TRADING_TEMPLATE_LONDON_NY.timeZone };
    expect(tradePayload({ ...base, exitReason: "target" }).exitReason).toBe("target");
    expect("exitReason" in tradePayload(base)).toBe(false);
    expect("exitReason" in tradePayload({ ...base, exitReason: null })).toBe(false);
    const missed: EntryForm = { ...FORM, fills: [], missed: true, planned: { time: "2026-11-19T08:20", side: "Sell", entry: 1.08425 } };
    expect("exitReason" in tradePayload({ ...base, form: missed, derived: deriveEntry(missed, ctx), exitReason: "stop" })).toBe(false);
    const fx = { from: "USD", rate: 0.78, date: "2026-11-18", source: "ecb" as const };
    expect(tradePayload({ ...base, form: missed, derived: deriveEntry(missed, ctx), fx })).not.toHaveProperty("fx");
  });

  it("Q190: the sized balance rides only with a session, in cents, and only when it is a real balance", () => {
    const base = { id: ID, accountId: ID, instrumentId: ID, modelId: ID, discretionary: false, tradeType: "live" as const, form: FORM, derived: deriveEntry(FORM, ctx), timeZone: TRADING_TEMPLATE_LONDON_NY.timeZone };
    const S = "00000000-0000-4000-8000-000000000002";
    expect(tradePayload({ ...base, backtestSessionId: S, sizedBalance: 101950.456 })).toMatchObject({ backtestSessionId: S, sizedBalance: 101950.46 });
    expect("sizedBalance" in tradePayload({ ...base, sizedBalance: 100000 })).toBe(false);
    for (const bad of [null, 0, 0.004, -5, Number.NaN, 1e12]) expect("sizedBalance" in tradePayload({ ...base, backtestSessionId: S, sizedBalance: bad })).toBe(false);
  });

  it("Q122: a typed swap rides on its fill, signed, and the save still adds up", () => {
    const p = payloadOf({ ...FORM, fills: [FORM.fills[0]!, { ...FORM.fills[1]!, swap: -6 }] });
    expect(p.legs[1]!.swap).toBe(-6);
    expect(p.net).toBeCloseTo(1956, 6);
    expect(tradeProblems(p)).toEqual([]);
  });

  it("No stop: no R, no risk, and still nothing to refuse", () => {
    const p = payloadOf({ ...FORM, noStop: true, stop: 1.08525 });
    expect(p).toMatchObject({ stop: null, noStop: true, risk: null, r: null, rStatus: "no-stop" });
    expect(tradeProblems(p)).toEqual([]);
  });

  it("a missed trade: planned entry and time, no fills, no money", () => {
    const p = payloadOf({ ...FORM, missed: true, planned: { time: "2026-11-19T08:20", side: "Sell", entry: 1.08425 } });
    expect(p).toMatchObject({ tradeType: "missed", entry: 1.08425, openedAt: "2026-11-19T08:20:00.000Z", legs: [], gross: null, net: null, r: null, rStatus: "missed", pips: null });
    expect(tradeProblems(p)).toEqual([]);
  });

  it("a discretionary trade may have no model (Q101); a rule-following one may not", () => {
    expect(tradeProblems(payloadOf(FORM, { modelId: null, discretionary: true }))).toEqual([]);
    expect(tradeProblems({ ...payloadOf(FORM), modelId: null })).toEqual(["Pick a model, or mark the trade discretionary."]);
  });

  it("refuses a form that still has something missing", () => {
    expect(() => payloadOf({ ...FORM, stop: null })).toThrow(/isn't ready to save/);
  });
});
