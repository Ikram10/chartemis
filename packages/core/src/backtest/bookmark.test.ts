import { describe, expect, it } from "vitest";
import {
  BOOKMARK_PROBLEMS,
  bookmarkAt,
  bookmarkFromForm,
  bookmarkProblems,
  bookmarkToForm,
  isChartUrl,
  moveBookmark,
  readHhmm,
  resumeRow,
  wallIn,
  type BacktestBookmark,
  type BookmarkForm,
} from "./bookmark";

const SYMBOLS = ["EURUSD", "USDCAD"];
const ok: BacktestBookmark = {
  at: "2026-03-10T10:35",
  zone: "Europe/London",
  symbol: "EURUSD",
  timeframe: "M5",
  chartUrl: "https://www.tradingview.com/chart/abc123/",
  skipped: [{ at: "2026-03-10T09:10", note: "Asia low sweep, no displacement" }],
  next: "London sweep of Asia low into 1.0720",
  openTrade: { direction: "long", entry: 1.0688, plan: "Exit at 1.0740 or 15:00" },
};

describe("bookmarkProblems", () => {
  it("accepts a full bookmark and a bare one", () => {
    expect(bookmarkProblems(ok, SYMBOLS)).toEqual({});
    expect(bookmarkProblems(bookmarkAt("2026-03-10T10:35", "Europe/London", "EURUSD"), SYMBOLS)).toEqual({});
  });

  it("names each problem once, in the form's words", () => {
    const bad: BacktestBookmark = {
      at: "2026-03-10 10:35",
      zone: "Not/AZone",
      symbol: "GBPJPY",
      timeframe: "5 minutes",
      chartUrl: "javascript:alert(1)",
      skipped: [{ at: "", note: "" }],
      next: "one\ntwo",
      openTrade: { direction: "short", entry: 0, plan: "" },
    };
    expect(bookmarkProblems(bad, SYMBOLS)).toEqual({
      at: BOOKMARK_PROBLEMS.at,
      zone: BOOKMARK_PROBLEMS.zone,
      symbol: BOOKMARK_PROBLEMS.symbol,
      timeframe: BOOKMARK_PROBLEMS.timeframe,
      chartUrl: BOOKMARK_PROBLEMS.chartUrl,
      skippedAt: BOOKMARK_PROBLEMS.skippedAt,
      skippedNote: BOOKMARK_PROBLEMS.skippedNote,
      next: BOOKMARK_PROBLEMS.next,
      openEntry: BOOKMARK_PROBLEMS.openEntry,
      openPlan: BOOKMARK_PROBLEMS.openPlan,
    });
  });

  it("refuses a time in the hour a clock change skips", () => {
    // London springs forward at 01:00 on 29 Mar 2026: 01:30 never happens.
    expect(bookmarkProblems({ ...ok, at: "2026-03-29T01:30" }, SYMBOLS).at).toBe(BOOKMARK_PROBLEMS.atSkipped);
  });

  it("holds the limits: 10 skipped, 140, 280", () => {
    const skip = (n: number) => Array.from({ length: n }, (_, i) => ({ at: "2026-03-10T09:10", note: `Setup ${i}` }));
    expect(bookmarkProblems({ ...ok, skipped: skip(10) }, SYMBOLS)).toEqual({});
    expect(bookmarkProblems({ ...ok, skipped: skip(11) }, SYMBOLS).skippedCount).toBe(BOOKMARK_PROBLEMS.skippedCount);
    expect(bookmarkProblems({ ...ok, skipped: [{ at: "2026-03-10T09:10", note: "x".repeat(140) }] }, SYMBOLS)).toEqual({});
    expect(bookmarkProblems({ ...ok, skipped: [{ at: "2026-03-10T09:10", note: "x".repeat(141) }] }, SYMBOLS).skippedNote).toBeDefined();
    expect(bookmarkProblems({ ...ok, next: "x".repeat(280) }, SYMBOLS)).toEqual({});
    expect(bookmarkProblems({ ...ok, next: "x".repeat(281) }, SYMBOLS).next).toBeDefined();
    expect(bookmarkProblems({ ...ok, openTrade: { direction: "long", entry: 1.1, plan: "x".repeat(281) } }, SYMBOLS).openPlan).toBeDefined();
    // Characters, not UTF-16 units: 280 emoji is one line of 280.
    expect(bookmarkProblems({ ...ok, next: "🎯".repeat(280) }, SYMBOLS)).toEqual({});
  });

  it("takes typed timeframes up to 8 letters or digits", () => {
    expect(bookmarkProblems({ ...ok, timeframe: "M3" }, SYMBOLS)).toEqual({});
    expect(bookmarkProblems({ ...ok, timeframe: "12345678" }, SYMBOLS)).toEqual({});
    expect(bookmarkProblems({ ...ok, timeframe: "123456789" }, SYMBOLS).timeframe).toBeDefined();
    expect(bookmarkProblems({ ...ok, timeframe: null }, SYMBOLS)).toEqual({});
  });
});

describe("isChartUrl", () => {
  it("takes only absolute https addresses", () => {
    expect(isChartUrl("https://www.tradingview.com/chart/abc/")).toBe(true);
    expect(isChartUrl("HTTPS://example.com")).toBe(true);
    for (const bad of ["http://example.com", "javascript:alert(1)", "data:text/html,x", "//example.com", "https://", "https://user:pw@example.com", "https://exa mple.com", "ftp://x.com", `https://x.com/${"a".repeat(500)}`]) {
      expect(isChartUrl(bad), bad).toBe(false);
    }
  });
});

describe("the form", () => {
  const form: BookmarkForm = {
    date: "2026-03-10",
    time: "1035",
    zone: "Europe/London",
    symbol: "EURUSD",
    timeframe: " m5 ",
    chartUrl: " ",
    skipped: [
      { time: "9:10", note: " Asia low sweep " },
      { time: "", note: "" },
    ],
    next: "",
    openTrade: { direction: "long", entry: "1,0688", plan: " Exit at 1.0740 " },
  };

  it("reads typed text into a bookmark: trimmed, empties to none, times on the bookmark's day", () => {
    const { bookmark, problems } = bookmarkFromForm(form, SYMBOLS);
    expect(problems).toEqual({});
    expect(bookmark).toEqual({
      at: "2026-03-10T10:35",
      zone: "Europe/London",
      symbol: "EURUSD",
      timeframe: "M5",
      chartUrl: null,
      skipped: [{ at: "2026-03-10T09:10", note: "Asia low sweep" }],
      next: null,
      openTrade: { direction: "long", entry: 1.0688, plan: "Exit at 1.0740" },
    });
  });

  it("round-trips through Edit", () => {
    const back = bookmarkFromForm(bookmarkToForm(ok), SYMBOLS);
    expect(back).toEqual({ bookmark: ok, problems: {} });
  });

  it("says when a time or an entry can't be read", () => {
    const { problems } = bookmarkFromForm({ ...form, time: "25:00", skipped: [{ time: "", note: "x" }], openTrade: { direction: "long", entry: "", plan: "p" } }, SYMBOLS);
    expect(Object.keys(problems)).toEqual(["at", "skippedAt", "openEntry"]);
  });

  it("reads HH:MM leniently", () => {
    expect(readHhmm("9:05")).toBe("09:05");
    expect(readHhmm("0905")).toBe("09:05");
    expect(readHhmm("23:59")).toBe("23:59");
    expect(readHhmm("24:00")).toBeNull();
    expect(readHhmm("9:5")).toBeNull();
  });
});

describe("resumeRow", () => {
  it("fills date, open and symbol in the bookmark's own zone", () => {
    expect(resumeRow(ok, "Europe/London", SYMBOLS)).toEqual({ date: "2026-03-10", open: "10:35", symbol: "EURUSD", missingSymbol: null });
  });

  it("moves a bookmark written in another zone across the date boundary", () => {
    // 23:30 New York on Tue 10 Mar 2026 (EDT, −4) is 03:30 Wed 11 Mar in London (GMT).
    const ny = { ...ok, at: "2026-03-10T23:30", zone: "America/New_York" };
    expect(resumeRow(ny, "Europe/London", SYMBOLS)).toEqual({ date: "2026-03-11", open: "03:30", symbol: "EURUSD", missingSymbol: null });
  });

  it("follows each zone's own DST week", () => {
    // New York is on EDT from 8 Mar 2026, London on GMT until 29 Mar: a 4-hour gap, not 5.
    expect(wallIn("2026-03-12T08:00", "America/New_York", "Europe/London")).toBe("2026-03-12T12:00");
    // From 29 Mar both are on summer time: 5 hours again.
    expect(wallIn("2026-03-30T08:00", "America/New_York", "Europe/London")).toBe("2026-03-30T13:00");
    // Before 8 Mar: EST and GMT, 5 hours.
    expect(wallIn("2026-03-06T08:00", "America/New_York", "Europe/London")).toBe("2026-03-06T13:00");
  });

  it("names an instrument that isn't offered any more, and keeps the time", () => {
    expect(resumeRow({ ...ok, symbol: "GBPJPY" }, "Europe/London", SYMBOLS)).toEqual({ date: "2026-03-10", open: "10:35", symbol: null, missingSymbol: "GBPJPY" });
  });

  it("gives nothing for an unreadable time", () => {
    expect(resumeRow({ ...ok, at: "2026-03-29T01:30", zone: "Europe/London" }, "America/New_York", SYMBOLS)).toBeNull();
    expect(resumeRow({ ...ok, at: "nope" }, "Europe/London", SYMBOLS)).toBeNull();
  });

  it("is pure: resuming twice gives the same row and changes nothing", () => {
    const before = JSON.stringify(ok);
    expect(resumeRow(ok, "Europe/London", SYMBOLS)).toEqual(resumeRow(ok, "Europe/London", SYMBOLS));
    expect(JSON.stringify(ok)).toBe(before);
  });
});

describe("moveBookmark", () => {
  it("moves only the time, zone and pair; notes stay", () => {
    expect(moveBookmark(ok, "2026-03-10T11:20", "Europe/London", "USDCAD")).toEqual({ ...ok, at: "2026-03-10T11:20", symbol: "USDCAD" });
  });
});
