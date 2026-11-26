import { describe, expect, it } from "vitest";
import { drawdownRiskState } from "../accounts/drawdown";
import { maxLossPerDay, riskCapPct, tradeWithinMaxLoss } from "../progress/progress";
import { INSTRUMENTS_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_LONDON_NY as T, TRADING_TEMPLATE_SOURCES } from "../templates/trading";
import { groupReleases, newsRestriction } from "../time/news";
import { clockMinutes, executionWindowAt, isClockShifted, normalGapMinutes, sessionAt, sessionScheduleForDate } from "../time/sessions";
import { wallTime, zonedWallTimeToUtc } from "../time/zones";
import { deriveSession, deriveWindow } from "../trade/derive";
import { NEWS_CATALOGUE } from "./news-catalogue";
import { emptyTradingSettings } from "./empty";
import { instrumentIssues, instrumentProblems, settingsIssues, settingsProblems } from "./problems";
import type { TradingSettings } from "./types";

const hm = (h: number, m = 0) => h * 60 + m;
const at = (zone: string, y: number, mo: number, d: number, h: number, mi = 0) => zonedWallTimeToUtc(y, mo, d, h, mi, zone);

/** A Tokyo trader: plain Tokyo times, no anchor, one session with two windows. */
const TOKYO: TradingSettings = {
  ...T,
  timeZone: "Asia/Tokyo",
  anchorZone: null,
  sessions: [{ id: "tokyo", label: "Tokyo", start: hm(9), end: hm(15), entriesAllowed: true }],
  executionWindows: [
    { id: "open", label: "Open", sessionId: "tokyo", start: hm(9), end: hm(10) },
    { id: "close", label: "Close", sessionId: "tokyo", start: hm(14), end: hm(15) },
  ],
  news: { releases: [{ key: "us-cpi", mode: "window", minutes: 30 }], cancelPendingMinutesBefore: null, lateRelease: null },
};

/** A New York trader with sessions in New York time (no anchor), one across midnight. */
const NEW_YORK: TradingSettings = {
  ...T,
  timeZone: "America/New_York",
  anchorZone: null,
  sessions: [
    { id: "asia", label: "Asia", start: hm(19), end: hm(2), entriesAllowed: false },
    { id: "ny", label: "New York", start: hm(9, 30), end: hm(16), entriesAllowed: true },
  ],
  executionWindows: [{ id: "first-hour", label: "First hour", sessionId: "ny", start: hm(9, 30), end: hm(10, 30) }],
  news: { ...T.news, lateRelease: null },
};

describe("sessions on a user's clock", () => {
  it("the template's normal gap is 5 hours and mismatch weeks shift (as playbook §1)", () => {
    expect(normalGapMinutes(T, 2027)).toBe(300);
    const mismatch = at("Europe/London", 2027, 3, 15, 6, 15);
    expect(isClockShifted(mismatch, T)).toBe(true);
    expect(clockMinutes(mismatch, T)).toBe(hm(7, 15));
  });

  it("with no anchor, sessions are plain times all year, and never shift", () => {
    for (const month of [1, 4, 7, 10]) {
      const t = at("Asia/Tokyo", 2026, month, 12, 9, 30);
      expect(isClockShifted(t, TOKYO)).toBe(false);
      expect(sessionAt(t, TOKYO)?.id).toBe("tokyo");
      expect(deriveWindow(t, TOKYO)).toBe("Open");
      expect(deriveSession(t, TOKYO)).toBe("tokyo");
    }
    expect(sessionAt(at("Asia/Tokyo", 2026, 3, 12, 8, 59), TOKYO)).toBeNull();
  });

  it("a New York trader's evening session runs across midnight", () => {
    expect(sessionAt(at("America/New_York", 2026, 11, 10, 23), NEW_YORK)?.id).toBe("asia");
    expect(sessionAt(at("America/New_York", 2026, 11, 11, 1, 59), NEW_YORK)?.id).toBe("asia");
    expect(sessionAt(at("America/New_York", 2026, 11, 11, 2), NEW_YORK)).toBeNull();
    const asia = sessionScheduleForDate("2026-11-10", NEW_YORK).find((b) => b.id === "asia")!;
    expect(asia.end.getTime() - asia.start.getTime()).toBe(7 * 60 * 60_000);
    expect(wallTime(asia.end, "America/New_York")).toMatchObject({ day: 11, hour: 2 });
    expect(executionWindowAt(at("America/New_York", 2026, 7, 1, 9, 45), NEW_YORK)?.label).toBe("First hour");
  });
});

describe("news rules on a user's list", () => {
  const cpi = (date: string, time: string) => groupReleases([{ currency: "USD", date, time, name: "CPI m/m" }], TOKYO)[0]!;

  it("a release the user set to a window stops entries for their minutes, on their clock", () => {
    const r = newsRestriction(cpi("2026-11-12", "22:30"), TOKYO);
    expect(r).toMatchObject({ kind: "no-entries", matched: "CPI", from: "22:00", to: "23:00", cancelPendingAt: null });
  });

  it("a release the user didn't pick does nothing, whatever the template says", () => {
    const nfp = groupReleases([{ currency: "USD", date: "2026-11-06", time: "22:30", name: "Non-Farm Payrolls" }], TOKYO)[0]!;
    expect(newsRestriction(nfp, TOKYO)).toEqual({ kind: "none" });
  });

  it("with no late-release rule, a block falls on the entries-allowed session it is in, or nothing", () => {
    const blocking: TradingSettings = { ...TOKYO, news: { ...TOKYO.news, releases: [{ key: "us-cpi", mode: "session", minutes: null }] } };
    expect(newsRestriction(cpi("2026-11-12", "10:00"), blocking)).toMatchObject({ kind: "session-blocked", session: "tokyo" });
    expect(newsRestriction(cpi("2026-11-12", "22:30"), blocking)).toMatchObject({ kind: "session-blocked", session: null });
  });

  it("a block inside a session that started the day before blocks that session", () => {
    const evening: TradingSettings = {
      ...TOKYO,
      timeZone: "America/New_York",
      sessions: [{ id: "evening", label: "Evening", start: hm(20), end: hm(2), entriesAllowed: true }],
      executionWindows: [],
      news: { ...TOKYO.news, releases: [{ key: "us-cpi", mode: "session", minutes: null }] },
    };
    const release = groupReleases([{ currency: "USD", date: "2026-11-13", time: "01:00", name: "CPI m/m" }], evening)[0]!;
    expect(newsRestriction(release, evening)).toMatchObject({ kind: "session-blocked", session: "evening" });
  });

  it("the template lists every catalogue release, and the catalogue keys are unique", () => {
    expect(new Set(NEWS_CATALOGUE.map((e) => e.key)).size).toBe(NEWS_CATALOGUE.length);
    expect(T.news.releases.map((r) => r.key)).toEqual(NEWS_CATALOGUE.map((e) => e.key));
  });
});

describe("risk rules that are off", () => {
  const off = { maxRiskPct: null, discretionRiskPct: null, drawdown: null };

  it("no risk cap: the cap is null and only the loss check applies", () => {
    expect(riskCapPct({ discretion: true, reducedRisk: true }, off)).toBeNull();
    expect(tradeWithinMaxLoss({ net: -1000, risk: 1000, commission: 0, swap: 0, riskPct: 9, capPct: null })).toBe(true);
  });

  it("the lowest cap that applies wins; one that is off doesn't apply", () => {
    expect(riskCapPct({ discretion: true, reducedRisk: false }, { ...off, maxRiskPct: 1 })).toBe(1);
    expect(riskCapPct({ discretion: true, reducedRisk: true }, T.risk)).toBe(0.5);
    expect(riskCapPct({ discretion: false, reducedRisk: true }, { ...T.risk, drawdown: { triggerPct: -4, reducedRiskPct: 0.25, restoreFraction: 1 } })).toBe(0.25);
  });

  it("no daily stop: Max loss per day doesn't apply", () => {
    expect(maxLossPerDay(-50, true, null)).toBe("not-applicable");
  });

  it("the drawdown rule takes its own numbers", () => {
    const state = drawdownRiskState([100_000, 97_000], { triggerPct: -3, restoreFraction: 1 });
    expect(state.reducedRisk).toBe(true);
    expect(drawdownRiskState([100_000, 97_000, 99_999.99], { triggerPct: -3, restoreFraction: 1 }).reducedRisk).toBe(true);
    expect(drawdownRiskState([100_000, 97_000, 100_000], { triggerPct: -3, restoreFraction: 1 }).reducedRisk).toBe(false);
  });
});

describe("the London/NY FX template against the trading docs", () => {
  it("risk_management §1 and §3 values, each with its source", () => {
    expect(T.risk).toEqual({
      maxRiskPct: 1,
      discretionRiskPct: 0.5,
      dailyStopPct: -2,
      maxTradesPerDay: 3,
      maxOpenRiskPct: 1,
      drawdown: { triggerPct: -5, reducedRiskPct: 0.5, restoreFraction: 0.5 },
      orderType: "limit",
      stopNeverWidened: true,
    });
    for (const key of Object.keys(T.risk)) expect(TRADING_TEMPLATE_SOURCES[key as keyof typeof TRADING_TEMPLATE_SOURCES], key).toMatch(/risk_management\.md §[13]/);
    expect(T.news.cancelPendingMinutesBefore).toBe(15);
    expect(T.news.releases.filter((r) => r.mode === "window").map((r) => [r.key, r.minutes])).toEqual([["us-retail-sales", 15], ["us-pce", 15]]);
  });
});

describe("settingsProblems", () => {
  it("the template and the other setups are valid", () => {
    expect(settingsProblems(T)).toEqual([]);
    expect(settingsProblems(TOKYO)).toEqual([]);
    expect(settingsProblems(NEW_YORK)).toEqual([]);
    expect(instrumentProblems(INSTRUMENTS_TEMPLATE_LONDON_NY)).toEqual([]);
  });

  it("names each problem", () => {
    const bad: TradingSettings = {
      ...T,
      timeZone: "Mars/Olympus",
      risk: { ...T.risk, maxRiskPct: 0, dailyStopPct: 2, maxTradesPerDay: 1.5, drawdown: { triggerPct: -5, reducedRiskPct: 2, restoreFraction: 0 } },
      sessions: [
        { id: "a", label: "A", start: hm(7), end: hm(10), entriesAllowed: true },
        { id: "b", label: "B", start: hm(9), end: hm(12), entriesAllowed: false },
        { id: "c", label: "C", start: hm(13), end: hm(13), entriesAllowed: true },
      ],
      executionWindows: [{ id: "w", label: "W", sessionId: "a", start: hm(9), end: hm(11) }],
      news: { releases: [{ key: "us-cpi", mode: "window", minutes: null }, { key: "made-up", mode: "warn", minutes: null }], cancelPendingMinutesBefore: -1, lateRelease: { fromSessionId: "a", blocksSessionId: "b" } },
    };
    expect(settingsProblems(bad)).toEqual([
      "Risk per trade must be above 0% and at most 100%.",
      "Discretionary risk can't be above your risk per trade.",
      "The daily stop must be a loss of more than 0% and at most 100%.",
      "Trades per day must be a whole number from 1 to 100.",
      "The reduced risk must be below your risk per trade.",
      "Recover more than 0% and at most 100% of the drawdown.",
      '"Mars/Olympus" is not a time zone.',
      "C: it must end after it starts.",
      "A and B overlap.",
      "W must sit inside A.",
      "CPI: the window is a whole number of minutes from 1 to 240.",
      'Unknown news release "made-up".',
      "Cancel limits a whole number of minutes before, from 0 to 240.",
      "The late-release rule must block a session with entries allowed, not B.",
    ]);
  });

  it("Q114: anchoring is only for zones whose normal season is January", () => {
    expect(settingsProblems({ ...T, timeZone: "Australia/Sydney" })).toEqual([
      "Australia/Sydney keeps summer time in January, so sessions can't be anchored here. Turn the anchor off and write the times in your own zone.",
    ]);
    expect(settingsProblems({ ...TOKYO, timeZone: "Australia/Sydney" })).toEqual([]);
    expect(settingsProblems({ ...T, timeZone: "Asia/Tokyo" })).toEqual([]);
  });

  it("refuses overlapping windows, a discretion cap above the max, and a late rule that blocks a finished session", () => {
    const windows: TradingSettings = {
      ...T,
      executionWindows: [...T.executionWindows, { id: "x", label: "7:30 - 8:30", sessionId: "london", start: hm(7, 30), end: hm(8, 30) }],
      risk: { ...T.risk, discretionRiskPct: 2 },
      news: { ...T.news, lateRelease: { fromSessionId: "lull", blocksSessionId: "london" } },
    };
    expect(settingsProblems(windows)).toEqual([
      "Discretionary risk can't be above your risk per trade.",
      "7 - 8am and 7:30 - 8:30 overlap.",
      "8 - 9am and 7:30 - 8:30 overlap.",
      "The late-release rule can't block London: it is over by the time London Lull starts.",
    ]);
  });

  it("each problem names its field, and an overlap marks both rows", () => {
    const fields = settingsIssues({ ...T, sessions: [...T.sessions, { id: "x", label: "X", start: hm(7, 30), end: hm(8), entriesAllowed: true }] }).map((i) => i.field);
    expect(fields).toEqual(expect.arrayContaining(["session:london", "session:x"]));
    expect(instrumentIssues([{ id: "a", symbol: "EURUSD", label: "EUR/USD", pipSize: 0, pipValue: { kind: "fixed", amount: 10 } }])).toEqual([
      { field: "instrument:a:pipSize", message: "EURUSD: the pip size must be above 0." },
    ]);
    expect(settingsIssues({ ...T, risk: { ...T.risk, drawdown: { triggerPct: 3, reducedRiskPct: 0.5, restoreFraction: 0.5 } } })).toEqual([
      { field: "risk.drawdown.trigger", message: "The drawdown must be more than 0% and at most 100%." },
    ]);
  });

  it("a new user's settings have every rule off and pass the checks", () => {
    const empty = emptyTradingSettings("Asia/Tokyo");
    expect(settingsIssues(empty)).toEqual([]);
    expect(Object.values(empty.risk).filter((v) => v !== null && v !== "any" && v !== false)).toEqual([]);
  });

  it("instruments: a symbol, a name, a pip size and a pip value above 0, once each", () => {
    expect(
      instrumentProblems([
        { id: "1", symbol: "EURUSD", label: "EUR/USD", pipSize: 0, pipValue: { kind: "fixed", amount: 10 } },
        { id: "2", symbol: "eurusd", label: "", pipSize: 0.0001, pipValue: { kind: "fixed", amount: Number.NaN } },
      ]),
    ).toEqual(["EURUSD: the pip size must be above 0.", "eurusd is listed twice.", "eurusd needs a name.", "eurusd: the pip value must be above 0."]);
  });
});
