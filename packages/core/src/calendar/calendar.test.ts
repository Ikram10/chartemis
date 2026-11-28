import { describe, expect, it } from "vitest";
import { TRADING_TEMPLATE_LONDON_NY as T } from "../templates/trading";
import { groupReleases, newsRestriction } from "../time/news";
import { dedupeEvents, parseIcs, toCalendarItem } from "./index";
import { BEA_ICS, BLS_ICS_SYNTHETIC, BOC_ICS, CENSUS_HTML, ECB_HTML, FED_JSON, STATCAN_HTML } from "./samples";
import { parseBea, parseBls, parseBoc, parseCensus, parseClock12, parseEcb, parseFed, parseStatcan } from "./sources";
import type { SourceEvent } from "./types";

const iso = (e: SourceEvent) => e.at.toISOString();
const find = (events: readonly SourceEvent[], re: RegExp) => {
  const hit = events.find((e) => re.test(e.title));
  expect(hit, `no event matching ${re}`).toBeDefined();
  return hit!;
};
/** The restriction a release made of every event at that instant puts on Ikram's template. */
const restrictionAt = (events: readonly SourceEvent[], at: string, currency = "USD") => {
  const items = events.filter((e) => iso(e) === at && e.currency === currency).map((e) => toCalendarItem(e, T.timeZone));
  const releases = groupReleases(items, T);
  expect(releases).toHaveLength(1);
  return newsRestriction(releases[0]!, T);
};

describe("BLS (ICS; synthetic sample until the first real fetch)", () => {
  const { events, skipped } = parseBls(BLS_ICS_SYNTHETIC);
  it("reads zoned starts through the US-Eastern alias and UTC starts", () => {
    expect(iso(find(events, /^Consumer Price Index/))).toBe("2026-12-10T13:30:00.000Z");
    expect(iso(find(events, /^State Employment/))).toBe("2026-12-18T15:00:00.000Z");
  });
  it("names the Employment Situation so the NFP rule finds it, and CPI and NFP block the session", () => {
    const nfp = find(events, /Employment Situation/);
    expect(nfp.title).toBe("Non-farm payrolls (Employment Situation for November 2026)");
    expect(restrictionAt(events, iso(nfp))).toMatchObject({ kind: "session-blocked", matched: "NFP" });
    expect(restrictionAt(events, "2026-12-10T13:30:00.000Z")).toMatchObject({ kind: "session-blocked", matched: "CPI" });
  });
  it("state jobs are not NFP; an all-day item has no release time and is skipped", () => {
    expect(restrictionAt(events, "2026-12-18T15:00:00.000Z")).toEqual({ kind: "none" });
    expect(skipped).toEqual([{ reason: "all-day event, no release time", text: "Federal holiday" }]);
  });
});

describe("BEA (ICS)", () => {
  const { events, skipped } = parseBea(BEA_ICS);
  it("reads both DTSTART forms and every event", () => {
    expect(events).toHaveLength(6);
    expect(skipped).toEqual([]);
    expect(iso(find(events, /^U\.S\. International Trade/))).toBe("2025-01-07T13:30:00.000Z");
  });
  it("unfolds a title folded inside an escape", () => {
    expect(find(events, /Third Estimate/).title).toBe("GDP (Third Estimate), Industries, Corporate Profits, State GDP, and State Personal Income, 3rd Quarter 2026");
    expect(find(events, /Advance Estima/).title).toBe("Gross Domestic Product, 4th Quarter and Year 2024 (Advance Estimate)");
  });
  it("Personal Income and Outlays is PCE (±15 min); GDP alone is not", () => {
    expect(find(events, /October 2026/).title).toBe("Personal Income and Outlays, October 2026 (PCE)");
    expect(restrictionAt(events, "2026-11-25T13:30:00.000Z")).toMatchObject({ kind: "no-entries", matched: "Core PCE", from: "13:15", to: "13:45" });
    expect(restrictionAt(events, "2025-01-30T13:30:00.000Z")).toEqual({ kind: "none" });
  });
});

describe("Census (HTML list view)", () => {
  const { events } = parseCensus(CENSUS_HTML);
  it("reads every row at its Eastern time", () => {
    expect(events.map((e) => [e.title.slice(0, 20), iso(e)])).toEqual([
      ["Quarterly Services S", "2026-12-10T15:00:00.000Z"],
      ["Business Formation S", "2026-12-11T15:00:00.000Z"],
      ["Retail Sales (Advanc", "2026-12-16T13:30:00.000Z"],
      ["Manufacturing and Tr", "2026-12-16T15:00:00.000Z"],
      ["New Residential Cons", "2026-12-17T13:30:00.000Z"],
    ]);
  });
  it("Advance Monthly Sales for Retail and Food Services is Retail Sales (±15 min)", () => {
    expect(restrictionAt(events, "2026-12-16T13:30:00.000Z")).toMatchObject({ kind: "no-entries", matched: "Retail Sales" });
    expect(restrictionAt(events, "2026-12-16T15:00:00.000Z")).toEqual({ kind: "none" });
  });
});

describe("Fed Board (calendar JSON)", () => {
  const { events, skipped } = parseFed(FED_JSON);
  it("keeps the FOMC lines, speeches and testimony, and leaves statistical releases out", () => {
    expect(events.map((e) => e.title).sort()).toEqual([
      "FOMC minutes",
      "FOMC press conference",
      "FOMC statement and federal funds rate decision",
      "Fed speech: Governor Michael S. Barr",
      "Fed speech: Vice Chair Philip N. Jefferson",
      "Fed speech: Vice Chair for Supervision Michelle W. Bowman",
      "Fed testimony: Vice Chair for Supervision Michelle W. Bowman",
    ]);
    expect(skipped).toEqual([]);
  });
  it("the FOMC statement is 14:00 Eastern and blocks a session; minutes and speeches warn", () => {
    const statement = find(events, /^FOMC statement/);
    expect(iso(statement)).toBe("2026-12-09T19:00:00.000Z");
    expect(restrictionAt(events, iso(statement))).toMatchObject({ kind: "session-blocked", matched: "FOMC" });
    expect(restrictionAt(events, iso(find(events, /^FOMC minutes/)))).toEqual({ kind: "warning", reason: "FOMC minutes or Fed speech" });
    expect(restrictionAt(events, iso(find(events, /^Fed testimony/)))).toEqual({ kind: "warning", reason: "FOMC minutes or Fed speech" });
  });
  it("refuses a file that isn't the calendar", () => {
    expect(parseFed("<html>").skipped).toEqual([{ reason: "not JSON", text: "" }]);
    expect(parseFed('{"items":[]}').skipped).toEqual([{ reason: "no events list", text: "" }]);
  });
  it("reads 12-hour clocks", () => {
    expect(parseClock12("2:00 p.m.")).toEqual({ hour: 14, minute: 0 });
    expect(parseClock12("12:00 p.m.")).toEqual({ hour: 12, minute: 0 });
    expect(parseClock12("12:30 a.m.")).toEqual({ hour: 0, minute: 30 });
    expect(parseClock12("noon")).toEqual({ hour: 12, minute: 0 });
    expect(parseClock12("")).toBeNull();
    expect(parseClock12("13:00 p.m.")).toBeNull();
  });
});

describe("Bank of Canada (ICS)", () => {
  const { events } = parseBoc(BOC_ICS);
  it("keeps interest rate announcements only, as a warning", () => {
    expect(events.map((e) => [e.title, iso(e)])).toEqual([
      ["BoC interest rate decision (Interest Rate Announcement)", "2026-12-09T14:45:00.000Z"],
      ["BoC interest rate decision (Interest Rate Announcement and Monetary Policy Report)", "2027-01-27T14:45:00.000Z"],
    ]);
    expect(restrictionAt(events, "2026-12-09T14:45:00.000Z", "CAD")).toEqual({ kind: "warning", reason: "ECB or BoC rate decision" });
  });
});

describe("ECB (HTML schedule)", () => {
  const { events } = parseEcb(ECB_HTML);
  it("one decision per monetary policy meeting, on its last day at 14:15 Frankfurt (the usual time)", () => {
    expect(events.map((e) => [iso(e), e.timeBasis])).toEqual([
      ["2026-12-17T13:15:00.000Z", "usual"],
      ["2027-02-04T13:15:00.000Z", "usual"],
      ["2027-03-18T13:15:00.000Z", "usual"],
    ]);
    expect(restrictionAt(events, "2026-12-17T13:15:00.000Z", "EUR")).toEqual({ kind: "warning", reason: "ECB or BoC rate decision" });
  });
});

describe("Statistics Canada (HTML, the next two weeks)", () => {
  it("keeps CPI and the Labour Force Survey at 08:30 Eastern, as the jobs warning", () => {
    const { events } = parseStatcan(STATCAN_HTML);
    expect(events.map((e) => [e.title, iso(e), e.timeBasis])).toEqual([["Labour Force Survey, November 2026 (employment change, unemployment rate)", "2026-12-04T13:30:00.000Z", "usual"]]);
    expect(restrictionAt(events, "2026-12-04T13:30:00.000Z", "CAD")).toEqual({ kind: "warning", reason: "Euro-area or Canadian jobs" });
  });
  it("a range across New Year puts December in the year before, and CPI warns", () => {
    const html = `<h2>December 28, 2026<span>&#160;to&#160;</span>January 8, 2027</h2><p>Releases are published in <em>The Daily</em> at 8:30 a.m. Eastern.</p>
      <h3 class="hd1">December&#160;29</h3><div class="rtitle">Consumer Price Index, <span class="refper">November 2026</span></div>
      <h3 class="hd1">January&#160;8</h3><div class="rtitle">Labour Force Survey, <span class="refper">December 2026</span></div>`;
    const { events } = parseStatcan(html);
    expect(events.map(iso)).toEqual(["2026-12-29T13:30:00.000Z", "2027-01-08T13:30:00.000Z"]);
    expect(restrictionAt(events, "2026-12-29T13:30:00.000Z", "CAD")).toEqual({ kind: "warning", reason: "Euro-area or Canadian CPI" });
  });
  it("a page without the range heading gives nothing, and says why", () => {
    expect(parseStatcan("<html></html>")).toEqual({ events: [], skipped: [{ reason: "no date range heading", text: "" }] });
  });
});

describe("iCalendar reader", () => {
  it("floating starts use the calendar's zone; an unknown zone is reported", () => {
    const ics = "BEGIN:VCALENDAR\nX-WR-TIMEZONE:America/New_York\nBEGIN:VEVENT\nSUMMARY:A\nDTSTART:20260701T083000\nEND:VEVENT\nBEGIN:VEVENT\nSUMMARY:B\nDTSTART;TZID=Mars/Olympus:20260701T083000\nEND:VEVENT\nEND:VCALENDAR";
    const [a, b] = parseIcs(ics);
    expect(a!.at!.toISOString()).toBe("2026-07-01T12:30:00.000Z");
    expect(b).toMatchObject({ at: null, problem: 'unknown time zone "Mars/Olympus"' });
  });
});

describe("events on the user's clock", () => {
  it("a release becomes a line item in the user's zone, and duplicates collapse", () => {
    const e: SourceEvent = { source: "bls", sourceId: "x", title: "CPI", currency: "USD", at: new Date("2026-12-10T13:30:00Z"), timeBasis: "published" };
    expect(toCalendarItem(e, "Europe/London")).toEqual({ currency: "USD", date: "2026-12-10", time: "13:30", name: "CPI" });
    expect(toCalendarItem(e, "Asia/Tokyo")).toEqual({ currency: "USD", date: "2026-12-10", time: "22:30", name: "CPI" });
    expect(dedupeEvents([e, { ...e }, { ...e, sourceId: "y" }])).toHaveLength(2);
  });
});

describe("rules audit, 28 Nov 2026", () => {
  it("state-level PCE is not Core PCE (BEA's real titles)", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "SUMMARY:Real Personal Consumption Expenditures by State and Real Personal Income by State\, 2025",
      "DTSTART:20261210T133000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Gross Domestic Product by State and Personal Consumption Expenditures by State\, 2024",
      "DTSTART:20250926T140000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");
    const { events } = parseBea(ics);
    expect(events).toHaveLength(2);
    for (const e of events) expect(restrictionAt(events, iso(e))).toEqual({ kind: "none" });
  });
  it("BLS: 'The Employment Situation' is NFP; 'Employment Situation of Veterans' is not", () => {
    const ics = [
      "BEGIN:VCALENDAR",
      "BEGIN:VEVENT",
      "SUMMARY:The Employment Situation for November 2026",
      "DTSTART:20261204T133000Z",
      "END:VEVENT",
      "BEGIN:VEVENT",
      "SUMMARY:Employment Situation of Veterans\, 2026",
      "DTSTART:20270318T140000Z",
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\n");
    const { events } = parseBls(ics);
    expect(events.map((e) => e.title)).toEqual(["Non-farm payrolls (The Employment Situation for November 2026)", "Employment Situation of Veterans, 2026"]);
    expect(restrictionAt(events, "2027-03-18T14:00:00.000Z")).toEqual({ kind: "none" });
  });
  it("Fed entries spanning several days are skipped, never placed on the wrong day", () => {
    const { events, skipped } = parseFed(JSON.stringify({ events: [{ type: "Speeches", title: "Speech - Governor X", month: "2026-10", days: "31-1", time: "9:00 a.m." }] }));
    expect(events).toEqual([]);
    expect(skipped[0]!.reason).toBe("no date");
  });
});
