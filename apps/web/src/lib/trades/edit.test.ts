import { describe, expect, it } from "vitest";
import { editableReason, formOfTrade, type EditLegRow, type EditTradeRow } from "./edit";

const ROW: EditTradeRow = {
  id: "t1",
  account_id: "a1",
  instrument_id: "i1",
  model_id: "m1",
  discretionary: false,
  direction: "long",
  trade_type: "live",
  source: "manual",
  backtest_session_id: null,
  no_stop: false,
  stop: 1.1,
  target: 1.12,
  entry: 1.105,
  opened_at: "2026-11-19T08:42:00Z",
};

const leg = (at: string, side: string, price: number, lots = 1, commission = 2.5, swap = 0): EditLegRow => ({ side, at, price, lots, commission, swap });

describe("editableReason", () => {
  it("lets a live trade typed by hand be edited", () => expect(editableReason(ROW)).toBeNull());
  it("refuses an imported trade", () => expect(editableReason({ ...ROW, source: "ctrader" })).toBe("imported"));
  it("refuses a backtest session trade first", () => expect(editableReason({ ...ROW, source: "ctrader", backtest_session_id: "s1" })).toBe("backtest"));
  it("refuses a sample trade", () => expect(editableReason({ ...ROW, trade_type: "sample" })).toBe("sample"));
});

describe("formOfTrade", () => {
  it("puts the fills back in the user's zone, minutes only, fee in commission", () => {
    // 08:42 UTC in November is 08:42 in London; 09:10:30 keeps its seconds.
    const r = formOfTrade(ROW, [leg("2026-11-19T08:42:00Z", "buy", 1.105), leg("2026-11-19T09:10:30Z", "sell", 1.11, 1, 2.5, -0.4)], "Europe/London");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.form.fills).toEqual([
      { time: "2026-11-19T08:42", side: "Buy", price: 1.105, lots: 1, commission: 2.5, fee: 0, swap: 0 },
      { time: "2026-11-19T09:10:30", side: "Sell", price: 1.11, lots: 1, commission: 2.5, fee: 0, swap: -0.4 },
    ]);
    expect(r.form).toMatchObject({ accountId: "a1", pair: "i1", model: "m1", stop: 1.1, target: 1.12, missed: false, backtestSessionId: null });
  });

  it("reads times in the zone given (New York, five hours behind)", () => {
    const r = formOfTrade(ROW, [leg("2026-11-19T14:30:00Z", "buy", 1.105)], "America/New_York");
    expect(r.ok && r.form.fills[0]!.time).toBe("2026-11-19T09:30");
  });

  it("keeps no stop as no stop", () => {
    const r = formOfTrade({ ...ROW, no_stop: true, stop: 1.2 }, [leg("2026-11-19T08:42:00Z", "buy", 1.105)], "Europe/London");
    expect(r.ok && r.form).toMatchObject({ noStop: true, stop: null });
  });

  it("holds an overnight trade over two consecutive days", () => {
    const r = formOfTrade(ROW, [leg("2026-11-19T21:00:00Z", "sell", 1.105), leg("2026-11-20T07:00:00Z", "buy", 1.1)], "Europe/London");
    expect(r.ok).toBe(true);
  });

  it("refuses fills over three days, or two days apart", () => {
    const three = formOfTrade(ROW, [leg("2026-11-18T08:00:00Z", "buy", 1.1), leg("2026-11-19T08:00:00Z", "sell", 1.1, 0.5), leg("2026-11-20T08:00:00Z", "sell", 1.1, 0.5)], "Europe/London");
    expect(three).toEqual({ ok: false, reason: "long-hold" });
    const gap = formOfTrade(ROW, [leg("2026-11-18T08:00:00Z", "buy", 1.1), leg("2026-11-20T08:00:00Z", "sell", 1.1)], "Europe/London");
    expect(gap).toEqual({ ok: false, reason: "long-hold" });
  });

  it("returns a missed trade's plan", () => {
    const r = formOfTrade({ ...ROW, trade_type: "missed", direction: "short" }, [], "Europe/London");
    expect(r.ok && r.form).toMatchObject({ missed: true, planned: { time: "2026-11-19T08:42", side: "Sell", entry: 1.105 } });
  });

  it("says why an imported trade can't be edited", () => {
    expect(formOfTrade({ ...ROW, source: "ctrader" }, [], "Europe/London")).toEqual({ ok: false, reason: "imported" });
  });
});
