import { describe, expect, it } from "vitest";
import { INSTRUMENTS_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_LONDON_NY } from "../templates/trading";
import { tradeProblems } from "../trade/save";
import { CTRADER_COLUMNS, groupTrades, parseExport } from "./ctrader";
import { importPayload } from "./payload";

const opts = { userZone: "Europe/London", instruments: INSTRUMENTS_TEMPLATE_LONDON_NY };
const ID = "00000000-0000-4000-8000-000000000001";
const EURUSD = { ...INSTRUMENTS_TEMPLATE_LONDON_NY.find((i) => i.symbol === "EURUSD")!, id: ID };
const USDCAD = { ...INSTRUMENTS_TEMPLATE_LONDON_NY.find((i) => i.symbol === "USDCAD")!, id: ID };

/** One closing deal in the export's column order; server time (Europe/Athens). */
const row = (p: { id?: string; symbol?: string; side?: string; volume: string; close: string; closePrice: string; profit: string; commission: string; swap?: string; stop?: string; target?: string }) => {
  const net = (Number(p.profit) + Number(p.commission) + Number(p.swap ?? 0)).toFixed(2);
  return [p.id ?? "9", p.symbol ?? "EURUSD.raw", p.side ?? "Sell", p.volume, "2026-11-19T10:42:00", "1.08425", p.close, p.closePrice, p.profit, p.commission, p.swap ?? "0.0", net, p.stop ?? "1.08525", p.target ?? "1.08225", "", "", "", "ctrader"].join(",");
};
const tradeOf = (...rows: string[]) => groupTrades(parseExport([CTRADER_COLUMNS.join(","), ...rows].join("\n"), opts).rows).trades[0]!;
const payloadOf = (trade: ReturnType<typeof tradeOf>, extra: Partial<Parameters<typeof importPayload>[0]> = {}) =>
  importPayload({ id: ID, accountId: ID, accountCurrency: "USD", instrument: EURUSD, settings: TRADING_TEMPLATE_LONDON_NY, trade, stop: trade.stop.kind === "given" ? trade.stop.stop : null, target: trade.target, ...extra });

describe("importPayload (a cTrader position as import_trades saves it)", () => {
  // 19 Nov: short 10 lots at 1.08425, two closes of 5 at 1.08225; $50 commission; +1.95R.
  const trade = tradeOf(
    row({ volume: "5", close: "2026-11-19T11:00:00", closePrice: "1.08225", profit: "1000.00", commission: "-25.00" }),
    row({ volume: "5", close: "2026-11-19T11:57:00", closePrice: "1.08225", profit: "1000.00", commission: "-25.00" }),
  );

  it("the file's P&L, commission as a positive cost on the closes, R from the stop, and nothing the database would refuse", () => {
    const p = payloadOf(trade);
    expect(p).toMatchObject({ direction: "short", gross: 2000, net: 1950, risk: expect.closeTo(1000, 6), r: expect.closeTo(1.95, 9), rStatus: "ok", noStop: false, stop: 1.08525, plannedR: expect.closeTo(2, 9), modelId: null, discretionary: false, positionId: "9", session: "london", window: "8 - 9am" });
    expect(p.legs.map((l) => [l.side, l.lots, l.commission, l.dedupeKey ?? null])).toEqual([
      ["sell", 10, 0, null],
      ["buy", 5, 25, "9|2026-11-19T09:00:00.000Z|5"],
      ["buy", 5, 25, "9|2026-11-19T09:57:00.000Z|5"],
    ]);
    expect(p.pips).toBeCloseTo(20, 9);
    expect(tradeProblems(p)).toEqual([]);
  });

  it("a swap charge is a positive cost, a swap credit negative; both are in net and R", () => {
    const p = payloadOf(tradeOf(row({ volume: "10", close: "2026-11-20T11:57:00", closePrice: "1.08225", profit: "2000.00", commission: "-50.00", swap: "-18.07" })));
    expect(p.legs[1]).toMatchObject({ swap: 18.07 });
    expect(p.net).toBeCloseTo(1931.93, 9);
    expect(tradeProblems(p)).toEqual([]);
    const credit = payloadOf(tradeOf(row({ volume: "10", close: "2026-11-20T11:57:00", closePrice: "1.08225", profit: "2000.00", commission: "-50.00", swap: "5.00" })));
    expect(credit.net).toBeCloseTo(1955, 9);
  });

  it("no stop in the file, or a moved stop with none typed: No stop, no R, the P&L kept", () => {
    const none = payloadOf(tradeOf(row({ volume: "10", close: "2026-11-19T11:57:00", closePrice: "1.08225", profit: "2000.00", commission: "-50.00", stop: "" })));
    expect(none).toMatchObject({ noStop: true, stop: null, r: null, risk: null, rStatus: "no-stop", net: 1950 });
    expect(tradeProblems(none)).toEqual([]);
    const moved = tradeOf(row({ volume: "10", close: "2026-11-19T11:57:00", closePrice: "1.08225", profit: "2000.00", commission: "-50.00", stop: "1.08425" }));
    expect(moved.stop.kind).toBe("needs-initial");
    expect(payloadOf(moved, { stop: null }).rStatus).toBe("no-stop");
    // The initial stop typed on the preview gives it its R.
    expect(payloadOf(moved, { stop: 1.08525 })).toMatchObject({ rStatus: "ok", r: expect.closeTo(1.95, 9) });
  });

  it("Q115: an account in another currency keeps the file's P&L and has no R", () => {
    const p = payloadOf(trade, { accountCurrency: "GBP" });
    expect(p).toMatchObject({ net: 1950, r: null, risk: null, rStatus: "no-pip-value" });
    expect(tradeProblems(p)).toEqual([]);
  });

  it("Q199: into a session, a pip value in another currency uses the session's rate; the rates and balance ride along", () => {
    // A GBP account: EUR/USD's pip value is $10 a lot, so at 0.79 it is £7.90; 10 lots × 10 pips = £790.
    const p = payloadOf(trade, { accountCurrency: "GBP", session: { rates: { USD: 0.79 }, sizedBalance: 101950.456 } });
    expect(p).toMatchObject({ rStatus: "ok", risk: expect.closeTo(790, 6), r: expect.closeTo(1950 / 790, 9), fxRates: { USD: 0.79 }, sizedBalance: 101950.46 });
    expect(tradeProblems(p)).toEqual([]);
    // No rate for the currency: no R still (Q115), the rates still sent.
    expect(payloadOf(trade, { accountCurrency: "GBP", session: { rates: {}, sizedBalance: null } })).toMatchObject({ rStatus: "no-pip-value", r: null, fxRates: {} });
    // A live account's import sends neither.
    expect(payloadOf(trade)).not.toHaveProperty("fxRates");
    expect(payloadOf(trade)).not.toHaveProperty("sizedBalance");
  });

  it("Q115 reopened: on a live account, the ECB rate before it opened gives it an R, and is stored", () => {
    const fx = { from: "USD", rate: 0.79, date: "2026-11-18", source: "ecb" as const };
    const p = payloadOf(trade, { accountCurrency: "GBP", fx });
    expect(p).toMatchObject({ rStatus: "ok", risk: expect.closeTo(790, 6), r: expect.closeTo(1950 / 790, 9), fx });
    expect(p).not.toHaveProperty("fxRates");
    expect(tradeProblems(p)).toEqual([]);
    // Into a session, the session's rates win and no ECB rate is stored.
    expect(payloadOf(trade, { accountCurrency: "GBP", fx, session: { rates: { USD: 0.8 }, sizedBalance: null } })).not.toHaveProperty("fx");
  });

  it("never falls back to live FX for a session missing its own rate", () => {
    const fx = { from: "USD", rate: 0.79, date: "2026-11-18", source: "ecb" as const };
    const p = payloadOf(trade, { accountCurrency: "GBP", fx, session: { rates: {}, sizedBalance: null } });
    expect(p).toMatchObject({ net: 1950, r: null, risk: null, rStatus: "no-pip-value" });
    expect(p.fx).toBeFalsy();
  });

  it("USD/CAD: risk at the entry rate's pip value", () => {
    const t = tradeOf(row({ symbol: "USDCAD.raw", side: "Buy", volume: "10", close: "2026-11-19T11:57:00", closePrice: "1.39400", profit: "1434.72", commission: "-50.00", stop: "1.38900", target: "" }).replace(",1.08425,", ",1.39000,"));
    const p = payloadOf(t, { instrument: USDCAD });
    expect(p.risk).toBeCloseTo(10 * 10 * (10 / 1.39), 6);
    expect(tradeProblems(p)).toEqual([]);
  });

  it("an imported trade may wait for its model; a typed one may not (0019)", () => {
    const p = payloadOf(trade);
    expect(tradeProblems(p)).toEqual([]);
    const { positionId: _drop, ...typed } = p;
    expect(tradeProblems({ ...typed, legs: typed.legs.map(({ dedupeKey: _k, ...l }) => l) })).toEqual(["Pick a model, or mark the trade discretionary."]);
  });
});
