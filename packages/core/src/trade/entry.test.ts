import { describe, expect, it } from "vitest";
import { templateInstrument, TRADING_TEMPLATE_LONDON_NY } from "../templates/trading";
import { clockIn, dateKeyIn, parseWallTime, toWallTime } from "../time/zones";
import { deriveEntry, type EntryForm } from "./entry";
import { pipValueFor } from "./pip";

const EURUSD = templateInstrument("EURUSD");
const USDCAD = templateInstrument("USDCAD");
const ctx = { accountCurrency: "USD", settings: TRADING_TEMPLATE_LONDON_NY };

/** fixtures.md 19 Nov: short 10 lots at 1.08425, SL 1.08525, TP 1.08225, $50 round turn. */
const NOV_19: EntryForm = {
  instrument: EURUSD,
  fills: [
    { time: "2026-11-19T08:42", side: "Sell", price: 1.08425, lots: 10, commission: 25, fee: 0 },
    { time: "2026-11-19T09:57", side: "Buy", price: 1.08225, lots: 10, commission: 25, fee: 0 },
  ],
  stop: 1.08525,
  target: 1.08225,
  hasModel: true,
  noStop: false,
  missed: false,
  planned: { time: "", side: "Buy", entry: null },
};

describe("deriveEntry (Phase 4A, from the lab's Add trade)", () => {
  it("the 19 Nov trade: +1.95R net, planned 2R, 8 - 9am in London", () => {
    const d = deriveEntry(NOV_19, ctx);
    expect(d.direction).toBe("short");
    expect(d.gross).toBeCloseTo(2000, 6);
    expect(d.net).toBeCloseTo(1950, 6);
    expect(d.r).toMatchObject({ kind: "ok", risk: expect.closeTo(1000, 6), r: expect.closeTo(1.95, 9) });
    expect(d.plannedR).toBeCloseTo(2, 9);
    expect(d.window).toBe("8 - 9am");
    expect(d.session).toBe("london");
    expect(d.missing).toEqual([]);
  });

  it("reads the times in another zone when told (a backtest chart zone, V1.2 P1): same instant, same window", () => {
    const ny: EntryForm = { ...NOV_19, fills: NOV_19.fills.map((f) => ({ ...f, time: f.time.replace("T08:42", "T03:42").replace("T09:57", "T04:57") })) };
    const d = deriveEntry(ny, { ...ctx, readZone: "America/New_York" });
    const london = deriveEntry(NOV_19, ctx);
    expect(d.openedAt?.toISOString()).toBe(london.openedAt?.toISOString());
    expect(d.window).toBe("8 - 9am");
    expect(d.session).toBe("london");
    expect(d.r).toMatchObject({ kind: "ok", r: expect.closeTo(1.95, 9) });
  });
  it("orders fills by time, whatever order they were typed in", () => {
    const d = deriveEntry({ ...NOV_19, fills: [...NOV_19.fills].reverse() }, ctx);
    expect(d.direction).toBe("short");
    expect(d.r?.kind).toBe("ok");
  });

  it("a stop on the profit side is refused with its reason", () => {
    const d = deriveEntry({ ...NOV_19, stop: 1.08325 }, ctx);
    expect(d.stopCheck).toEqual({ ok: false, reason: "stop-on-profit-side" });
    expect(d.r).toEqual({ kind: "invalid-stop", reason: "stop-on-profit-side" });
    expect(d.missing).toContain("A stop on the loss side of entry (or tick No stop)");
  });

  it("No stop: no R, and nothing asked for", () => {
    const d = deriveEntry({ ...NOV_19, noStop: true }, ctx);
    expect(d.r).toEqual({ kind: "no-stop" });
    expect(d.missing).toEqual([]);
  });

  it("exit lots below entry lots can't be saved as one trade", () => {
    const fills = [NOV_19.fills[0]!, { ...NOV_19.fills[1]!, lots: 6 }];
    const d = deriveEntry({ ...NOV_19, fills }, ctx);
    expect(d.lotsMatch).toBe(false);
    expect(d.r).toBeNull();
    expect(d.missing).toContain("Exit lots equal to entry lots");
  });

  it("a missed trade is planned only: no fills, no R, the planned side and time", () => {
    const d = deriveEntry({ ...NOV_19, fills: NOV_19.fills, missed: true, planned: { time: "2026-11-19T08:20", side: "Sell", entry: 1.08425 } }, ctx);
    expect(d.direction).toBe("short");
    expect(d.r).toBeNull();
    expect(d.gross).toBeNull();
    expect(d.plannedR).toBeCloseTo(2, 9);
    expect(d.window).toBe("8 - 9am");
    expect(d.missing).toEqual([]);
  });

  it("the model is required unless the caller allows a trade with none (Q101)", () => {
    expect(deriveEntry({ ...NOV_19, hasModel: false }, ctx).missing).toEqual(["Model"]);
    expect(deriveEntry({ ...NOV_19, hasModel: false }, { ...ctx, requireModel: false }).missing).toEqual([]);
  });

  it("USD/CAD: profit converts at each exit's rate, risk at the entry rate (19 Nov 2026)", () => {
    const d = deriveEntry(
      {
        ...NOV_19,
        instrument: USDCAD,
        fills: [
          { time: "2026-11-10T08:15", side: "Buy", price: 1.39, lots: 10, commission: 25, fee: 0 },
          { time: "2026-11-10T09:00", side: "Sell", price: 1.392, lots: 5, commission: 12.5, fee: 0 },
          { time: "2026-11-10T09:30", side: "Sell", price: 1.394, lots: 5, commission: 12.5, fee: 0 },
        ],
        stop: 1.389,
        target: null,
      },
      ctx,
    );
    const gross = 20 * 5 * (10 / 1.392) + 40 * 5 * (10 / 1.394);
    expect(d.gross).toBeCloseTo(gross, 6);
    expect(d.r).toMatchObject({ kind: "ok", risk: expect.closeTo(10 * 10 * (10 / 1.39), 6) });
  });

  it("Q115: a pip value in another currency gives no R, and says which currency it needs", () => {
    const d = deriveEntry(NOV_19, { ...ctx, accountCurrency: "GBP" });
    expect(d.r).toBeNull();
    expect(d.gross).toBeNull();
    expect(d.pipValueNeeded).toEqual({ currency: "GBP", instrumentCurrency: "USD" });
    // No pip value, no P&L either: the typed trade can't be saved (rules-auditor, 26 Nov).
    expect(d.missing).toEqual(["A pip value in GBP for this pair (Settings → Instruments)"]);
    expect(pipValueFor(EURUSD, "usd")).toBe(10);
    expect(pipValueFor({ ...EURUSD, pipValue: { kind: "fixed", amount: 8, currency: "GBP" } }, "GBP")).toBe(8);
  });

  it("a fill inside the UK's skipped hour (29 Mar 2026, 01:00–02:00) is bad data", () => {
    const fills = [{ ...NOV_19.fills[0]!, time: "2026-03-29T01:30" }, { ...NOV_19.fills[1]!, time: "2026-03-29T08:00" }];
    const d = deriveEntry({ ...NOV_19, fills }, ctx);
    expect(d.skippedTimes).toEqual([0]);
    expect(d.missing).toContain("A time your clock shows (a clock change skipped it)");
  });

  it("a mistyped time is reported, never dropped silently", () => {
    const fills = [{ ...NOV_19.fills[0]!, time: "2026-11-19T8:42" }, NOV_19.fills[1]!];
    const d = deriveEntry({ ...NOV_19, fills }, ctx);
    expect(d.malformedTimes).toEqual([0]);
    expect(d.missing).toContain("A date and time as YYYY-MM-DD HH:MM");
  });

  it("Q122: swap is signed, in net and R: a charge lowers R, a credit raises it", () => {
    const charge = deriveEntry({ ...NOV_19, fills: [NOV_19.fills[0]!, { ...NOV_19.fills[1]!, swap: 18 }] }, ctx);
    expect(charge.swap).toBe(18);
    expect(charge.net).toBeCloseTo(1932, 6);
    expect(charge.r).toMatchObject({ kind: "ok", r: expect.closeTo(1.932, 9) });
    const credit = deriveEntry({ ...NOV_19, fills: [NOV_19.fills[0]!, { ...NOV_19.fills[1]!, swap: -6 }] }, ctx);
    expect(credit.net).toBeCloseTo(1956, 6);
  });

  it("a commission or fee typed negative (as cTrader writes it) is a problem, never read as 0", () => {
    const fills = [{ ...NOV_19.fills[0]!, commission: -25 }, { ...NOV_19.fills[1]!, fee: -1 }];
    expect(deriveEntry({ ...NOV_19, fills }, ctx).missing).toEqual(["Commission and fees as positive amounts"]);
  });

  it("a missed trade needs no pip value in the account's currency: it is never priced (Q115)", () => {
    const missed = { ...NOV_19, missed: true, planned: { time: "2026-11-19T08:20", side: "Sell" as const, entry: 1.08425 } };
    expect(deriveEntry(missed, { ...ctx, accountCurrency: "GBP" }).missing).toEqual([]);
  });

  it("half-typed input never throws", () => {
    const fills = [{ ...NOV_19.fills[0]!, price: Number.NaN }, { ...NOV_19.fills[1]!, lots: -1, time: "2026-11-1" }];
    expect(() => deriveEntry({ ...NOV_19, fills, stop: 0, target: Number.NaN }, ctx)).not.toThrow();
  });
});

describe("wall-time helpers", () => {
  it("reads a wall time in a zone, seconds included", () => {
    const p = parseWallTime("2026-11-19T08:42:05", "Europe/London");
    expect(p.ok && p.at.toISOString()).toBe("2026-11-19T08:42:05.000Z");
    expect(parseWallTime("2026-11-19 10:42:05", "Europe/Athens")).toEqual(p);
    expect(p.ok && p.ambiguous).toBe(false);
  });

  it("refuses a skipped hour and a malformed date; a repeated hour takes its later occurrence", () => {
    expect(parseWallTime("2026-03-29T03:30:00", "Europe/Athens")).toEqual({ ok: false, reason: "skipped" });
    expect(parseWallTime("2026-02-30T08:00", "Europe/London")).toEqual({ ok: false, reason: "malformed" });
    expect(parseWallTime("19/11/2026 08:00", "Europe/London")).toEqual({ ok: false, reason: "malformed" });
    const repeated = parseWallTime("2026-10-25T01:30", "Europe/London");
    expect(repeated.ok && repeated.at.toISOString()).toBe("2026-10-25T01:30:00.000Z");
    expect(repeated.ok && repeated.ambiguous).toBe(true);
    const after = parseWallTime("2026-10-25T02:30", "Europe/London");
    expect(after.ok && after.ambiguous).toBe(false);
  });

  it("writes an instant back as a wall time, day key and clock in a zone", () => {
    const at = new Date("2026-11-19T23:30:09Z");
    expect(toWallTime(at, "Europe/Athens")).toBe("2026-11-20T01:30:09");
    expect(dateKeyIn(at, "Europe/Athens")).toBe("2026-11-20");
    expect(clockIn(at, "America/New_York")).toBe("18:30");
  });
});
