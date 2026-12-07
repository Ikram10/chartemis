import { describe, expect, it } from "vitest";
import { isSessionDate, SESSION_PROBLEMS, sessionPayload, sessionProblems, sessionRiskWarning, type BacktestSessionInput } from "./session";

const ok: BacktestSessionInput = {
  name: " SLQ London · Mar 2026 ",
  accountId: "11111111-1111-4111-8111-111111111111",
  modelId: "22222222-2222-4222-8222-222222222222",
  studiedOn: "2026-11-23",
  rangeFrom: "2026-03-02",
  rangeTo: "2026-03-20",
  symbol: " eurusd ",
  riskPct: 1,
  fxRates: {},
  commissionPerLot: 5,
  targetTrades: 30,
};
const with_ = (o: Partial<BacktestSessionInput>) => sessionProblems(sessionPayload({ ...ok, ...o }));

describe("sessionPayload", () => {
  it("trims the name, upper-cases the symbol, blank symbol is null", () => {
    expect(sessionPayload(ok)).toMatchObject({ name: "SLQ London · Mar 2026", symbol: "EURUSD", risk_pct: 1, commission_per_lot: 5, target_trades: 30 });
    expect(sessionPayload({ ...ok, symbol: "  " }).symbol).toBeNull();
  });
});

describe("sessionProblems", () => {
  it("a good session has none", () => expect(with_({})).toEqual([]));
  it("name", () => {
    expect(with_({ name: " " })).toEqual([SESSION_PROBLEMS.name]);
    expect(with_({ name: "x".repeat(81) })).toEqual([SESSION_PROBLEMS.name]);
    expect(with_({ name: "a\nb" })).toEqual([SESSION_PROBLEMS.name]);
    expect(with_({ name: "x".repeat(80) })).toEqual([]);
  });
  it("account and model", () => {
    expect(with_({ accountId: "" })).toEqual([SESSION_PROBLEMS.account]);
    expect(with_({ modelId: "nope" })).toEqual([SESSION_PROBLEMS.model]);
  });
  it("dates: real days 2000–2100; the range ends on or after its start", () => {
    expect(with_({ rangeFrom: "2026-02-30" })).toEqual([SESSION_PROBLEMS.date]);
    expect(with_({ studiedOn: "1999-12-31" })).toEqual([SESSION_PROBLEMS.date]);
    expect(with_({ rangeTo: "2026-03-01" })).toEqual([SESSION_PROBLEMS.range]);
    expect(with_({ rangeTo: "2026-03-02" })).toEqual([]);
    expect(isSessionDate("2100-12-31")).toBe(true);
    expect(isSessionDate("2101-01-01")).toBe(false);
  });
  it("symbol, risk, cost, goal", () => {
    expect(with_({ symbol: "US 30" })).toEqual([SESSION_PROBLEMS.symbol]);
    expect(with_({ riskPct: 0 })).toEqual([SESSION_PROBLEMS.risk]);
    expect(with_({ riskPct: 1.005 })).toEqual([SESSION_PROBLEMS.risk]);
    expect(with_({ riskPct: null })).toEqual([]);
    expect(with_({ riskPct: 100 })).toEqual([]);
    expect(with_({ commissionPerLot: -0.01 })).toEqual([SESSION_PROBLEMS.cost]);
    expect(with_({ commissionPerLot: 0 })).toEqual([]);
    expect(with_({ targetTrades: 0 })).toEqual([SESSION_PROBLEMS.target]);
    expect(with_({ targetTrades: 2.5 })).toEqual([SESSION_PROBLEMS.target]);
    expect(with_({ targetTrades: null })).toEqual([]);
  });
  it("lists every problem in order", () => {
    expect(with_({ name: "", rangeTo: "2026-01-01", commissionPerLot: -1 })).toEqual([SESSION_PROBLEMS.name, SESSION_PROBLEMS.range, SESSION_PROBLEMS.cost]);
  });
});

describe("sessionRiskWarning (Q187)", () => {
  it("warns only above your Risk per trade", () => {
    expect(sessionRiskWarning(1, 1)).toBeNull();
    expect(sessionRiskWarning(null, 1)).toBeNull();
    expect(sessionRiskWarning(2, null)).toBeNull();
    expect(sessionRiskWarning(2, 1)).toMatch(/^2% is above your Risk per trade \(1%\)\. It saves/);
  });
});
