import { describe, expect, it } from "vitest";
import { quickEntryForm, type QuickEntryRow } from "../backtest/quick-entry";
import { ratesOk, sessionPayload, sessionProblems, SESSION_PROBLEMS } from "../backtest/session";
import { instrumentIssues } from "../settings/problems";
import { instrumentPayload } from "../settings/payload";
import { instrumentSpec, type Instrument } from "../settings/types";
import { templateInstrument, TRADING_TEMPLATE_LONDON_NY } from "../templates/trading";
import { decimalsOf, floorToStep, notional, tradeCosts } from "./costs";
import { deriveEntry } from "./entry";
import { pipValueFor, rateInto } from "./pip";
import { positionSize } from "./size";
import { instrumentWords, mixedWords } from "./words";

/** V1.2 P0-2 to P0-4 (Ikram, 6 Dec 2026): any market, its own costs, a session's fixed rate. Hand-calculated. */

const ES: Instrument = {
  id: "ES",
  symbol: "ES",
  label: "E-mini S&P 500",
  assetClass: "future",
  pipSize: 0.25,
  pipValue: { kind: "fixed", amount: 12.5 },
  unit: "contract",
  stepName: "tick",
  sizeStep: 1,
  minSize: 1,
  costs: { commissionPerUnit: 4.5 },
};
const AAPL: Instrument = {
  id: "AAPL",
  symbol: "AAPL",
  label: "Apple",
  assetClass: "stock",
  pipSize: 0.01,
  pipValue: { kind: "fixed", amount: 0.01 },
  unit: "share",
  stepName: "point",
  sizeStep: 1,
  minSize: 1,
  costs: { commissionPerUnit: 0.005 },
};
const BTC: Instrument = {
  id: "BTCUSD",
  symbol: "BTCUSD",
  label: "Bitcoin",
  assetClass: "crypto",
  pipSize: 0.01,
  pipValue: { kind: "fixed", amount: 0.01 },
  unit: "coin",
  sizeStep: 0.001,
  minSize: 0.001,
  costs: { notionalPct: 0.05 },
};
const EURUSD = templateInstrument("EURUSD");
const USDCAD = templateInstrument("USDCAD");

const row = (entry: number, stop: number, exit: number, direction: "long" | "short" = "long"): QuickEntryRow => ({
  openTime: "2026-03-02T09:00",
  closeTime: "2026-03-02T10:00",
  direction,
  entry,
  stop,
  target: null,
  exit,
});

describe("the contract spec (P0-2)", () => {
  it("an instrument that names nothing is a lot in pips, 0.01 step", () => {
    expect(instrumentSpec(EURUSD)).toEqual({ unit: "lot", stepName: "pip", sizeStep: 0.01, minSize: 0.01, costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: null } });
  });

  it("rounds down to the step", () => {
    expect(floorToStep(0.29, 0.01)).toBe(0.29);
    expect(floorToStep(2.99, 1)).toBe(2);
    expect(floorToStep(0.2, 0.001)).toBe(0.2);
    expect(floorToStep(6.329, 0.01)).toBe(6.32);
    expect([decimalsOf(0.25), decimalsOf(1), decimalsOf(1e-8)]).toEqual([2, 0, 8]);
  });

  it("ES: 1% of 100,000 on a 40-tick stop is 2 contracts, $9 commission, +1.991R", () => {
    const q = quickEntryForm(row(5000, 4990, 5020), { riskPct: 1, commissionPerLot: null }, { instrument: ES, accountCurrency: "USD", balance: 100_000 });
    expect(q.sizing).toMatchObject({ lots: 2, kind: "risk", commission: 9, fee: 0, costSource: "instrument" });
    const d = deriveEntry(q.form!, { accountCurrency: "USD", settings: TRADING_TEMPLATE_LONDON_NY });
    expect(d.gross).toBe(2000);
    expect(d.net).toBe(1991);
    expect(d.r?.kind === "ok" && d.r.r).toBeCloseTo(1.991, 9);
  });

  it("AAPL: 0.5% of 50,000 on a $0.75 stop is 333 shares, $1.67 commission", () => {
    const q = quickEntryForm(row(190, 189.25, 191), { riskPct: 0.5, commissionPerLot: null }, { instrument: AAPL, accountCurrency: "USD", balance: 50_000 });
    expect(q.sizing).toMatchObject({ lots: 333, commission: 1.67 });
    expect(notional(AAPL, 190, 333)).toBeCloseTo(63_270, 6);
  });

  it("BTC: 1% of 10,000 on a $500 stop is 0.2 coin; 0.05% of 24,200 notional is $12.10", () => {
    const q = quickEntryForm(row(60_000, 59_500, 61_000), { riskPct: 1, commissionPerLot: null }, { instrument: BTC, accountCurrency: "USD", balance: 10_000 });
    expect(q.sizing).toMatchObject({ lots: 0.2, commission: 12.1 });
  });

  it("no risk %: 1 unit on the step, or the minimum when larger", () => {
    const step = quickEntryForm(row(5000, 4990, 5020), { riskPct: null, commissionPerLot: null }, { instrument: { ...ES, sizeStep: 0.3, minSize: 0.3 }, accountCurrency: "USD", balance: 100_000 });
    expect(step.sizing).toMatchObject({ lots: 0.9, kind: "fixed" });
    const fixed = quickEntryForm(row(5000, 4990, 5020), { riskPct: null, commissionPerLot: null }, { instrument: { ...ES, minSize: 3 }, accountCurrency: "USD", balance: 100_000 });
    expect(fixed.sizing).toMatchObject({ lots: 3, kind: "fixed" });
  });

  it("a stop too wide for one contract takes the minimum and says so", () => {
    const q = quickEntryForm(row(5000, 4900, 5020), { riskPct: 0.1, commissionPerLot: null }, { instrument: ES, accountCurrency: "USD", balance: 10_000 });
    expect(q.sizing).toMatchObject({ lots: 1, kind: "minimum", aboveSessionRisk: true });
  });

  it("the size helper sizes to the step and minimum", () => {
    const s = positionSize({ direction: "long", entry: 5000, stop: 4990, riskPct: 1, balance: 100_000, instrument: ES, accountCurrency: "USD" });
    expect(s.ok && s.lots).toBe(2);
  });
});

describe("costs (P0-3)", () => {
  it("notional is price × size × pip value ÷ pip size", () => {
    expect(notional(EURUSD, 1.1, 1)).toBeCloseTo(110_000, 6);
    expect(notional(USDCAD, 1.39, 1)).toBeCloseTo(100_000, 6);
  });

  it("commission per unit, % of notional and the fee add up", () => {
    const i = { ...EURUSD, costs: { commissionPerUnit: 5, notionalPct: 0.001, feePerTrade: 1 } };
    // 2 × 5 + 0.001% × (220,000 + 220,200) = 10 + 4.402 → 14.40; fee 1.
    expect(tradeCosts({ instrument: i, accountCurrency: "USD", entry: 1.1, exit: 1.101, size: 2 })).toEqual({ commission: 14.4, fee: 1 });
  });

  it("a binary half cent rounds up", () => {
    expect(tradeCosts({ instrument: { ...EURUSD, costs: { commissionPerUnit: 1.005 } }, accountCurrency: "USD", entry: 1.1, exit: 1.1, size: 1 })).toEqual({ commission: 1.01, fee: 0 });
  });

  it("no costs set is none", () => {
    expect(tradeCosts({ instrument: EURUSD, accountCurrency: "USD", entry: 1.1, exit: 1.101, size: 2 })).toEqual({ commission: 0, fee: 0 });
  });

  it("a session's cost per unit overrides the instrument's", () => {
    const q = quickEntryForm(row(5000, 4990, 5020), { riskPct: 1, commissionPerLot: 3 }, { instrument: ES, accountCurrency: "USD", balance: 100_000 });
    expect(q.sizing).toMatchObject({ lots: 2, commission: 6, fee: 0, costSource: "session" });
  });

  it("a negative override is refused", () => {
    expect(quickEntryForm(row(5000, 4990, 5020), { riskPct: 1, commissionPerLot: -1 }, { instrument: ES, accountCurrency: "USD", balance: 100_000 }).problem).toBe("cost");
  });
});

describe("a session's fixed rate (P0-4)", () => {
  const gbp = { ...EURUSD, costs: { commissionPerUnit: 5 } };

  it("rates convert only between different currencies", () => {
    expect(rateInto("usd", "USD")).toBe(1);
    expect(rateInto("USD", "GBP")).toBeNull();
    expect(rateInto("USD", "GBP", { USD: 0.79 })).toBe(0.79);
    expect(pipValueFor(EURUSD, "GBP", 1.1)).toBeNull();
    expect(pipValueFor(EURUSD, "GBP", 1.1, { USD: 0.79 })).toBeCloseTo(7.9, 9);
  });

  it("a GBP account sizes EUR/USD at USD→GBP 0.79: 6.32 lots, £24.96 commission", () => {
    const q = quickEntryForm(row(1.1, 1.098, 1.104), { riskPct: 1, commissionPerLot: null, rates: { USD: 0.79 } }, { instrument: gbp, accountCurrency: "GBP", balance: 100_000 });
    expect(q.sizing).toMatchObject({ lots: 6.32, commission: 24.96 });
    const d = deriveEntry(q.form!, { accountCurrency: "GBP", settings: TRADING_TEMPLATE_LONDON_NY, rates: { USD: 0.79 } });
    expect(d.pipValueNeeded).toBeNull();
    // 40 pips × 6.32 × £7.90 = £1,997.12 gross; risk 20 × 6.32 × 7.90 = £998.56.
    expect(d.gross).toBeCloseTo(1997.12, 6);
    expect(d.r?.kind === "ok" && d.r.r).toBeCloseTo((1997.12 - 24.96) / 998.56, 9);
  });

  it("with no rate there is no size and no R (Q115)", () => {
    expect(quickEntryForm(row(1.1, 1.098, 1.104), { riskPct: 1, commissionPerLot: null }, { instrument: gbp, accountCurrency: "GBP", balance: 100_000 }).problem).toBe("pip-value");
  });

  it("session rates: three capital letters, above 0, at most 10", () => {
    expect(ratesOk({ USD: 0.79, EUR: 0.85 })).toBe(true);
    expect([ratesOk({ usd: 1 }), ratesOk({ USD: 0 }), ratesOk({ USD: 0.1234567 }), ratesOk([])]).toEqual([false, false, false, false]);
    const p = sessionPayload({
      name: "S",
      accountId: "11111111-1111-4111-8111-111111111111",
      modelId: "22222222-2222-4222-8222-222222222222",
      studiedOn: "2026-12-06",
      rangeFrom: "2026-03-02",
      rangeTo: "2026-03-20",
      symbol: null,
      riskPct: 1,
      commissionPerLot: 0.0045,
      fxRates: { USD: 0.79 },
      targetTrades: null,
    });
    expect(p.fx_rates).toEqual({ USD: 0.79 });
    expect(sessionProblems(p)).toEqual([]);
    expect(sessionProblems({ ...p, commission_per_lot: 0.00451 })).toEqual([SESSION_PROBLEMS.cost]);
    expect(sessionProblems({ ...p, commission_per_lot: null })).toEqual([]);
  });
});

describe("instrument checks", () => {
  it("the new fields are checked in core's words", () => {
    const bad = { ...ES, unit: "bar" as never, sizeStep: 0, costs: { commissionPerUnit: 0.00001, feePerTrade: -1, notionalPct: 11 }, pipValue: { kind: "fixed" as const, amount: 12.5, currency: "usd" } };
    expect(instrumentIssues([bad]).map((i) => i.field.split(":")[2])).toEqual(["unit", "currency", "sizeStep", "commission", "fee", "notional"]);
    expect(instrumentIssues([{ ...ES, minSize: 1.5 }]).map((i) => i.message)).toEqual(["ES: the smallest size must be a whole number of size steps, from one step to 1,000,000."]);
    expect(instrumentIssues([ES, AAPL, BTC, EURUSD])).toEqual([]);
  });

  it("the payload names every field, with the defaults written out", () => {
    expect(instrumentPayload(EURUSD)).toEqual({
      symbol: "EURUSD",
      label: "EUR/USD",
      assetClass: "forex",
      pipSize: 0.0001,
      pipValue: { kind: "fixed", amount: 10, currency: "USD" },
      unit: "lot",
      stepName: "pip",
      sizeStep: 0.01,
      minSize: 0.01,
      costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: null },
    });
  });
});

describe("an instrument's words (single and mixed screens)", () => {
  it("names a size in its unit, to its step", () => {
    const w = instrumentWords({});
    expect([w.unit, w.steps, w.size(0.25), w.size(1)]).toEqual(["lot", "pips", "0.25 lots", "1.00 lot"]);
    const es = instrumentWords({ unit: "contract", stepName: "tick", sizeStep: 1, minSize: 1 });
    expect([es.size(1), es.size(2), es.steps]).toEqual(["1 contract", "2 contracts", "ticks"]);
    expect(instrumentWords({ unit: "coin", stepName: "point", sizeStep: 0.001 }).size(0.2)).toBe("0.200 coins");
  });

  it("keeps a mixed screen's words plain", () => {
    expect(mixedWords([{}, {}])).toMatchObject({ size: "Lots", steps: "Pips", sameUnit: true });
    expect(mixedWords([{}, { unit: "contract", stepName: "tick" }])).toMatchObject({ size: "Size", steps: "Pips / points", sameUnit: false, sameStep: false });
  });
});
