import { TRADING_TEMPLATE_LONDON_NY as T } from "../templates/trading";
import { describe, expect, it } from "vitest";
import { riskCapPct } from "../progress/progress";
import { drawdownRiskState } from "./drawdown";
import { DAILY_LOSS_FORM_DEFAULTS, dailyLossFloor, floorStatus, isValidTimeZone, limitAmount, maxLossFloor, profitTargetBalance, tradingDay } from "./limits";

const FIVE = { kind: "pct", pct: 5 } as const;
const floorOf = (r: ReturnType<typeof dailyLossFloor>) => (r.status === "ok" ? r.floor : r.status);

describe("firm limits (Q71)", () => {
  it("a % limit uses the base balance, so a scaling plan moves it", () => {
    expect(limitAmount(FIVE, 100_000)).toBe(5_000);
    expect(limitAmount(FIVE, 125_000)).toBe(6_250);
    expect(limitAmount({ kind: "amount", amount: 3_000 }, 125_000)).toBe(3_000);
  });

  it("rejects limits that make no sense", () => {
    expect(() => limitAmount({ kind: "pct", pct: 0 }, 100_000)).toThrow(RangeError);
    expect(() => limitAmount({ kind: "pct", pct: 100.01 }, 100_000)).toThrow(RangeError);
    expect(() => limitAmount({ kind: "amount", amount: -1 }, 100_000)).toThrow(RangeError);
    expect(() => limitAmount(FIVE, 0)).toThrow(RangeError);
  });

  it("start-of-day balance: $102,000 at midnight on 100k gives a $97,000 floor", () => {
    expect(floorOf(dailyLossFloor({ basis: "start_of_day_balance", limit: FIVE, baseBalance: 100_000, dayStartBalance: 102_000 }))).toBe(97_000);
  });

  it("start-of-day equity needs equity and never guesses", () => {
    const base = { basis: "start_of_day_equity", limit: FIVE, baseBalance: 100_000, dayStartBalance: 102_000 } as const;
    expect(dailyLossFloor(base)).toEqual({ status: "needs-equity" });
    expect(floorOf(dailyLossFloor({ ...base, dayStartEquity: 101_000 }))).toBe(96_000);
  });

  it("higher of balance or equity takes the higher one", () => {
    const base = { basis: "higher_of_balance_or_equity", limit: FIVE, baseBalance: 100_000, dayStartBalance: 102_000 } as const;
    expect(floorOf(dailyLossFloor({ ...base, dayStartEquity: 103_000 }))).toBe(98_000);
    expect(floorOf(dailyLossFloor({ ...base, dayStartEquity: 101_000 }))).toBe(97_000);
    expect(dailyLossFloor(base)).toEqual({ status: "needs-equity" });
  });

  it("trailing equity follows the day's highest equity", () => {
    const base = { basis: "trailing_equity", limit: FIVE, baseBalance: 100_000, dayStartBalance: 102_000 } as const;
    expect(floorOf(dailyLossFloor({ ...base, highestEquityToday: 104_000 }))).toBe(99_000);
    expect(dailyLossFloor(base)).toEqual({ status: "needs-equity" });
  });

  it("max loss: static from the base balance, trailing from the high", () => {
    const limit = { kind: "pct", pct: 10 } as const;
    expect(maxLossFloor({ kind: "static", limit, baseBalance: 100_000 })).toEqual({ status: "ok", floor: 90_000 });
    expect(maxLossFloor({ kind: "trailing", trailingBase: "highest_balance", highestBalance: 108_000, limit, baseBalance: 100_000 })).toEqual({ status: "ok", floor: 98_000 });
    // A high below the base never lowers the floor.
    expect(maxLossFloor({ kind: "trailing", trailingBase: "highest_balance", highestBalance: 99_000, limit, baseBalance: 100_000 })).toEqual({ status: "ok", floor: 90_000 });
    expect(maxLossFloor({ kind: "trailing", trailingBase: "highest_equity", limit, baseBalance: 100_000 })).toEqual({ status: "needs-equity" });
  });

  it("profit target uses the base balance", () => {
    expect(profitTargetBalance({ kind: "pct", pct: 10 }, 125_000)).toBe(137_500);
  });

  it("equity exactly on the floor counts as hit (Q85), and unknown is never clear", () => {
    expect(floorStatus(97_000, 97_000)).toBe("hit");
    expect(floorStatus(96_999.99, 97_000)).toBe("hit");
    expect(floorStatus(97_000.01, 97_000)).toBe("clear");
    expect(floorStatus(0.1 + 0.2, 0.3)).toBe("hit");
    expect(floorStatus(null, 97_000)).toBe("unknown");
    expect(floorStatus(undefined, 97_000)).toBe("unknown");
    expect(floorStatus(Number.NaN, 97_000)).toBe("unknown");
  });

  it("a fixed profit target may be bigger than the base balance", () => {
    expect(profitTargetBalance({ kind: "amount", amount: 6_000 }, 5_000)).toBe(11_000);
  });

  it("a fixed loss limit above a lowered base reports it and does not throw", () => {
    const limit = { kind: "amount", amount: 5_000 } as const;
    expect(dailyLossFloor({ basis: "start_of_day_balance", limit, baseBalance: 4_000, dayStartBalance: 4_000 })).toEqual({ status: "limit-above-base" });
    expect(maxLossFloor({ kind: "static", limit, baseBalance: 4_000 })).toEqual({ status: "limit-above-base" });
    expect(maxLossFloor({ kind: "static", limit, baseBalance: 5_000 })).toEqual({ status: "ok", floor: 0 });
  });

  it("a blown account never throws, and its floor is never negative", () => {
    const limit = { kind: "amount", amount: 5_000 } as const;
    const base = { limit, baseBalance: 100_000 } as const;
    expect(dailyLossFloor({ ...base, basis: "start_of_day_balance", dayStartBalance: 3_000 })).toEqual({ status: "ok", floor: 0 });
    expect(dailyLossFloor({ ...base, basis: "start_of_day_balance", dayStartBalance: -250 })).toEqual({ status: "ok", floor: 0 });
    expect(dailyLossFloor({ ...base, basis: "start_of_day_equity", dayStartBalance: 3_000, dayStartEquity: -250 })).toEqual({ status: "ok", floor: 0 });
    expect(floorStatus(0, 0)).toBe("hit");
    expect(dailyLossFloor({ ...base, basis: "start_of_day_equity", dayStartBalance: 3_000, dayStartEquity: Number.NaN })).toEqual({ status: "needs-equity" });
  });

  it("accepts only real Area/Location zones or UTC", () => {
    for (const zone of ["Europe/Prague", "America/New_York", "America/Argentina/Buenos_Aires", "UTC"]) expect(isValidTimeZone(zone)).toBe(true);
    for (const zone of ["Mars/Olympus", "posix/Europe/Prague", "right/Europe/Prague", "Factory", "localtime", "posixrules", "", "EST"]) expect(isValidTimeZone(zone)).toBe(false);
  });

  it("the form's defaults are editable data with no firm in them", () => {
    expect(DAILY_LOSS_FORM_DEFAULTS).toEqual({ pct: 5, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "Europe/Prague" });
  });
});

describe("trading day at a firm's reset", () => {
  const PRAGUE = "Europe/Prague";
  const day = (iso: string, reset = "00:00", zone = PRAGUE) => tradingDay(new Date(iso), reset, zone);

  it("midnight Prague starts the new day, one instant earlier is the old day", () => {
    expect(day("2026-11-23T23:00:00Z").key).toBe("2026-11-24");
    expect(day("2026-11-23T22:59:59Z").key).toBe("2026-11-23");
    expect(day("2026-11-23T23:00:00Z").startsAt.toISOString()).toBe("2026-11-23T23:00:00.000Z");
  });

  it("follows summer time", () => {
    expect(day("2026-07-01T22:00:00Z").key).toBe("2026-07-02");
    expect(day("2026-07-01T21:59:00Z").key).toBe("2026-07-01");
  });

  it("is right on both DST change days", () => {
    expect(day("2026-03-28T23:00:00Z").startsAt.toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(day("2026-03-29T21:59:00Z").key).toBe("2026-03-29");
    expect(day("2026-03-29T22:00:00Z").key).toBe("2026-03-30");
    expect(day("2026-10-24T22:00:00Z").key).toBe("2026-10-25");
    expect(day("2026-10-25T22:59:00Z").key).toBe("2026-10-25");
    expect(day("2026-10-25T23:00:00Z").key).toBe("2026-10-26");
  });

  it("a reset inside the repeated hour happens once, at its second occurrence", () => {
    const reset = "02:30";
    expect(day("2026-10-25T00:45:00Z", reset).key).toBe("2026-10-24");
    expect(day("2026-10-25T01:29:00Z", reset).key).toBe("2026-10-24");
    expect(day("2026-10-25T01:30:00Z", reset).key).toBe("2026-10-25");
    expect(day("2026-10-25T01:45:00Z", reset).key).toBe("2026-10-25");
  });

  it("a reset inside a skipped hour happens at the jump", () => {
    expect(day("2026-03-29T00:59:00Z", "02:30").key).toBe("2026-03-28");
    expect(day("2026-03-29T01:00:00Z", "02:30").key).toBe("2026-03-29");
    expect(day("2026-03-29T01:00:00Z", "02:30").startsAt.toISOString()).toBe("2026-03-29T01:00:00.000Z");
    const NY = "America/New_York";
    expect(day("2026-03-08T07:00:00Z", "02:30", NY).startsAt.toISOString()).toBe("2026-03-08T07:00:00.000Z");
    expect(day("2026-03-08T06:59:00Z", "02:30", NY).key).toBe("2026-03-07");
    // Cuba's clocks jump at midnight, so the day starts at 01:00 local.
    expect(day("2026-03-08T05:00:00Z", "00:00", "America/Havana").startsAt.toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(day("2026-03-08T04:59:00Z", "00:00", "America/Havana").key).toBe("2026-03-07");
  });

  it("a repeated hour west of UTC also resets at the second occurrence", () => {
    const NY = "America/New_York";
    expect(day("2026-11-01T05:45:00Z", "01:30", NY).key).toBe("2026-10-31");
    expect(day("2026-11-01T06:30:00Z", "01:30", NY).key).toBe("2026-11-01");
  });

  it("takes the time as Postgres returns it, and nothing looser", () => {
    expect(day("2026-11-23T23:00:00Z", "00:00:00").key).toBe("2026-11-24");
    expect(() => day("2026-11-23T12:00:00Z", "07:30:15")).toThrow(RangeError);
    expect(() => day("2026-11-23T12:00:00Z", "24:00:00")).toThrow(RangeError);
  });

  it("handles a daytime reset and month ends", () => {
    expect(day("2026-11-30T16:59:00Z", "17:00", "UTC").key).toBe("2026-11-29");
    expect(day("2026-12-01T00:00:00Z", "17:00", "UTC").key).toBe("2026-11-30");
  });

  it("rejects a bad reset time", () => {
    expect(() => day("2026-11-23T12:00:00Z", "24:00")).toThrow(RangeError);
    expect(() => day("2026-11-23T12:00:00Z", "7:00")).toThrow(RangeError);
  });
});

describe("drawdown risk rule (risk_management §3, Q3)", () => {
  it("cuts at exactly −5.00%, not at −4.99%", () => {
    expect(drawdownRiskState([100_000, 95_010], T.risk.drawdown!).reducedRisk).toBe(false);
    expect(drawdownRiskState([100_000, 95_000], T.risk.drawdown!).reducedRisk).toBe(true);
  });

  it("deepest −5%: back to 1% at exactly −2.50%", () => {
    expect(drawdownRiskState([100_000, 95_000, 97_490], T.risk.drawdown!).reducedRisk).toBe(true);
    expect(drawdownRiskState([100_000, 95_000, 97_500], T.risk.drawdown!).reducedRisk).toBe(false);
  });

  it("deepest −8%: back to 1% at −4%", () => {
    const cut = drawdownRiskState([100_000, 92_000, 95_990], T.risk.drawdown!);
    expect(cut.reducedRisk).toBe(true);
    expect(cut.deepestPct).toBeCloseTo(-8);
    expect(cut.restoreAt?.pct).toBeCloseTo(-4);
    expect(cut.restoreAt?.inclusive).toBe(true);
    expect(drawdownRiskState([100_000, 92_000, 96_000], T.risk.drawdown!).reducedRisk).toBe(false);
  });

  it("falling back to −5% after restoring cuts risk again", () => {
    const again = drawdownRiskState([100_000, 92_000, 96_000, 95_000], T.risk.drawdown!);
    expect(again.reducedRisk).toBe(true);
    // The deepest point still sets the way back.
    expect(again.restoreAt?.pct).toBeCloseTo(-4);
    expect(drawdownRiskState([100_000, 92_000, 96_000, 95_500], T.risk.drawdown!).reducedRisk).toBe(false);
  });

  it("past −10%, risk stays cut until equity is better than −5% (Q82)", () => {
    const deep = drawdownRiskState([100_000, 88_000, 94_000], T.risk.drawdown!);
    expect(deep.reducedRisk).toBe(true);
    expect(deep.restoreAt).toEqual({ pct: -5, inclusive: false, equity: 95_000.01 });
    expect(drawdownRiskState([100_000, 88_000, 95_000], T.risk.drawdown!).reducedRisk).toBe(true);
    expect(drawdownRiskState([100_000, 88_000, 95_000.01], T.risk.drawdown!).reducedRisk).toBe(false);
  });

  it("exactly −10%: −5.00% stays cut, one cent better restores (Q82)", () => {
    const at = drawdownRiskState([100_000, 90_000, 95_000], T.risk.drawdown!);
    expect(at.reducedRisk).toBe(true);
    expect(at.restoreAt).toEqual({ pct: -5, inclusive: false, equity: 95_000.01 });
    expect(drawdownRiskState([100_000, 90_000, 95_000.01], T.risk.drawdown!).reducedRisk).toBe(false);
  });

  it("just short of −10%: half the deepest still restores, exactly", () => {
    const near = drawdownRiskState([100_000, 90_100], T.risk.drawdown!);
    expect(near.restoreAt?.pct).toBeCloseTo(-4.95);
    expect(near.restoreAt?.inclusive).toBe(true);
    expect(near.restoreAt?.equity).toBe(95_050);
    // Rounded to two decimals this level reads −5.00%, so the exact equity is what to show.
    expect(drawdownRiskState([100_000, 90_005], T.risk.drawdown!).restoreAt?.equity).toBe(95_002.5);
    expect(drawdownRiskState([100_000, 90_100, 95_050], T.risk.drawdown!).reducedRisk).toBe(false);
    expect(drawdownRiskState([100_000, 90_100, 95_049.99], T.risk.drawdown!).reducedRisk).toBe(true);
  });

  it("no restore level is reported while risk is not cut", () => {
    expect(drawdownRiskState([100_000, 96_000], T.risk.drawdown!).restoreAt).toBeNull();
  });

  it("a new equity peak resets the deepest drawdown", () => {
    const after = drawdownRiskState([100_000, 92_000, 101_000, 100_000], T.risk.drawdown!);
    expect(after.peak).toBe(101_000);
    expect(after.deepestPct).toBeCloseTo((-1_000 / 101_000) * 100);
    expect(after.reducedRisk).toBe(false);
  });

  it("returning exactly to the old peak restores risk but is not a new peak", () => {
    const back = drawdownRiskState([100_000, 92_000, 100_000], T.risk.drawdown!);
    expect(back.reducedRisk).toBe(false);
    expect(back.deepestPct).toBeCloseTo(-8);
  });

  it("is exact at a boundary that floating point would miss", () => {
    expect(drawdownRiskState([100_000.1, 95_000.1], T.risk.drawdown!).reducedRisk).toBe(false);
    expect(drawdownRiskState([100_000.2, 95_000.19], T.risk.drawdown!).reducedRisk).toBe(true);
  });

  it("feeds the risk cap", () => {
    const { reducedRisk } = drawdownRiskState([100_000, 94_000], T.risk.drawdown!);
    expect(riskCapPct({ discretion: false, reducedRisk }, T.risk)).toBe(0.5);
  });

  it("rejects bad equity", () => {
    expect(() => drawdownRiskState([], T.risk.drawdown!)).toThrow(RangeError);
    expect(() => drawdownRiskState([100_000, 0], T.risk.drawdown!)).toThrow(RangeError);
    expect(() => drawdownRiskState([100_000, Number.NaN], T.risk.drawdown!)).toThrow(RangeError);
  });
});
