import { describe, expect, it } from "vitest";
import type { TradeListRow } from "./mapping";
import { packRows, unpackRows } from "./pack-rows";
import { filterTradeRows, paginateRows, ratingRank, sortTradeRows } from "./table-view";

function row(overrides: Partial<TradeListRow> & { id: string }): TradeListRow {
  return {
    accountId: "acc-1",
    symbol: "EURUSD",
    direction: "long",
    tradeType: "live",
    openedAt: "2026-11-19T08:42:00Z",
    modelName: "SLQ",
    discretionary: false,
    window: "8 - 9am",
    net: 1950,
    r: 1.95,
    rStatus: "ok",
    result: "win",
    source: "manual",
    stop: 1.08425,
    entry: 1.08525,
    closedAt: "2026-11-19T10:15:00Z",
    gross: 2000,
    commission: -50,
    swap: 0,
    lots: 10,
    pips: 20,
    instrumentId: "inst-1",
    ...overrides,
  };
}

describe("LiveTradeTable helpers (P1-5)", () => {
  it("filters rows by symbol, formatted pair, model, tags, and note text", () => {
    const rows = [
      row({ id: "1", symbol: "EURUSD", modelName: "SLQ", noteText: "Clean sweep of London low" }),
      row({ id: "2", symbol: "USDCAD", modelName: "Traditional SMC", tagValues: ["market chased"], noteText: "Entered late after CPI" }),
      row({ id: "3", symbol: "MES", modelName: null, noteText: "Opening range breakout" }),
    ];
    expect(filterTradeRows(rows, "eur/usd").map((r) => r.id)).toEqual(["1"]);
    expect(filterTradeRows(rows, "london sweep").map((r) => r.id)).toEqual(["1"]);
    expect(filterTradeRows(rows, "cpi").map((r) => r.id)).toEqual(["2"]);
    expect(filterTradeRows(rows, "chased").map((r) => r.id)).toEqual(["2"]);
    expect(filterTradeRows(rows, "mes breakout").map((r) => r.id)).toEqual(["3"]);
    expect(filterTradeRows(rows, "   ").length).toBe(3);
  });

  it("matches a word found in a trade's note on the server, together with the row's own words", () => {
    const rows = [row({ id: "1", symbol: "EURUSD" }), row({ id: "2", symbol: "USDCAD" })];
    const inNotes = new Map([["cpi", new Set(["1", "2"])]]);
    expect(filterTradeRows(rows, "cpi").map((r) => r.id)).toEqual([]);
    expect(filterTradeRows(rows, "cpi", inNotes).map((r) => r.id)).toEqual(["1", "2"]);
    expect(filterTradeRows(rows, "eur/usd CPI", inNotes).map((r) => r.id)).toEqual(["1"]);
  });

  it("rows packed for the browser come back exactly, with repeated values sent once", () => {
    const rating = { grades: [{ star: 1, title: "Bias", numeral: null, passed: true }], dataFlag: false } as unknown as TradeListRow["rating"];
    const rows = [row({ id: "1", rating, tagValues: ["a", "b"], net: null }), row({ id: "2", rating: structuredClone(rating), stopSource: null }), row({ id: "3" })];
    const packed = packRows(rows);
    expect(packed.shared).toHaveLength(2);
    expect(unpackRows(JSON.parse(JSON.stringify(packed)))).toEqual(rows);
    expect(unpackRows(packRows([]))).toEqual([]);
  });

  it("sorts by Net in $, %, and pips modes with nulls sinking last", () => {
    const rows = [
      row({ id: "a", net: 500, pips: 12.5, r: 0.5, accountId: "acc-1" }),
      row({ id: "b", net: 2000, pips: 5.0, r: 2.0, accountId: "acc-2" }),
      row({ id: "c", net: null, pips: null, r: null, rStatus: "no-stop", accountId: "acc-1" }),
    ];
    const balances = { "acc-1": 10_000, "acc-2": 100_000 }; // a = +5%, b = +2%
    expect(sortTradeRows(rows, { column: "net", direction: "desc" }, "currency", balances).map((r) => r.id)).toEqual(["b", "a", "c"]);
    expect(sortTradeRows(rows, { column: "net", direction: "desc" }, "percent", balances).map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(sortTradeRows(rows, { column: "net", direction: "desc" }, "pips", balances).map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(sortTradeRows(rows, { column: "net", direction: "asc" }, "pips", balances).map((r) => r.id)).toEqual(["b", "a", "c"]);
  });

  it("ranks rules kept on the saved verdict: A+ > within the rules > Rule break > Not graded", () => {
    const aPlus = row({
      id: "1",
      graded: true,
      rating: {
        grades: [{ star: 1, title: "I", numeral: "I", passed: true }],
        passMark: 0.8,
        sectionCount: 1,
        automaticFail: false,
        discretionary: false,
        overRiskCap: false,
        dataFlag: false,
        executionStars: null,
        stored: { verdict: "ok", aPlus: true, basis: "sections", passed: 1, total: 1 },
      },
    });
    const ruleBreak = row({
      id: "2",
      graded: true,
      rating: {
        grades: [{ star: 1, title: "I", numeral: "I", passed: true }],
        passMark: 0.8,
        sectionCount: 1,
        automaticFail: true,
        discretionary: false,
        overRiskCap: false,
        dataFlag: false,
        executionStars: null,
        stored: { verdict: "rule-break", aPlus: false, basis: "sections", passed: 1, total: 1 },
      },
    });
    const ungraded = row({ id: "3", graded: false, rating: null });
    const within = row({ id: "4", graded: true, rating: { ...aPlus.rating!, stored: { ...aPlus.rating!.stored, aPlus: false, passed: 4, total: 5 } } });
    const flagged = row({ id: "5", graded: true, rating: { ...aPlus.rating!, dataFlag: true } });
    expect(ratingRank(aPlus)!).toBeGreaterThan(ratingRank(within)!);
    expect(ratingRank(aPlus)!).toBeGreaterThan(ratingRank(flagged)!);
    expect(ratingRank(within)!).toBeGreaterThan(ratingRank(ruleBreak)!);
    expect(ratingRank(aPlus)!).toBeGreaterThan(ratingRank(ruleBreak)!);
    expect(ratingRank(ruleBreak)!).toBeGreaterThan(ratingRank(ungraded)!);
  });

  it("paginates cleanly and clamps out-of-range pages", () => {
    const items = Array.from({ length: 62 }, (_, i) => i + 1);
    expect(paginateRows(items, 1, 25)).toMatchObject({ page: 1, pageCount: 3, start: 1, end: 25, total: 62 });
    expect(paginateRows(items, 3, 25)).toMatchObject({ page: 3, pageCount: 3, start: 51, end: 62, total: 62 });
    expect(paginateRows(items, 99, 25)).toMatchObject({ page: 3, pageCount: 3, start: 51, end: 62, total: 62 });
    expect(paginateRows([], 1, 25)).toMatchObject({ page: 1, pageCount: 1, start: 0, end: 0, total: 0 });
  });
});
