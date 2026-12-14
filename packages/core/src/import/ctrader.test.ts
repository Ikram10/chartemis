import { describe, expect, it } from "vitest";
import { INSTRUMENTS_TEMPLATE_LONDON_NY } from "../templates/trading";
import { CTRADER_COLUMNS, groupTrades, parseExport, previewImport } from "./ctrader";

const opts = { userZone: "Europe/London", instruments: INSTRUMENTS_TEMPLATE_LONDON_NY };
const HEADER = CTRADER_COLUMNS.join(",");

/** One closing deal, in the export's column order. Times are server time (Europe/Athens). */
function row(p: { id: string; symbol?: string; side?: string; volume?: string; open: string; close: string; openPrice?: string; closePrice?: string; profit?: string; commission?: string; swap?: string; net?: string; stop?: string; target?: string }) {
  const profit = p.profit ?? "1000.00";
  const commission = p.commission ?? "-25.00";
  const swap = p.swap ?? "0.0";
  const net = p.net ?? (Number(profit) + Number(commission) + Number(swap)).toFixed(2);
  return [p.id, p.symbol ?? "EURUSD.raw", p.side ?? "Sell", p.volume ?? "5", p.open, p.openPrice ?? "1.08425", p.close, p.closePrice ?? "1.08225", profit, commission, swap, net, p.stop ?? "1.08525", p.target ?? "1.08225", "", "", "", "ctrader"].join(",");
}
const file = (...rows: string[]) => [HEADER, ...rows].join("\n");

describe("parseExport (cTrader, Phase 4A)", () => {
  it("reads server time and gives UK wall times and UTC instants; the key is the close instant", () => {
    const { rows, problems } = parseExport(file(row({ id: "1", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:30" })), opts);
    expect(problems).toEqual([]);
    expect(rows[0]).toMatchObject({ symbol: "EURUSD", side: "Sell", volume: 5, openWall: "2026-11-19T08:42:00", closeWall: "2026-11-19T09:57:30" });
    expect(rows[0]!.key).toBe("1|2026-11-19T09:57:30.000Z|5");
  });

  it("an unknown symbol, a bad side or volume, and a skipped server hour are row problems, not a failed file", () => {
    const { rows, problems } = parseExport(
      file(
        row({ id: "1", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" }),
        row({ id: "2", symbol: "GBPJPY.raw", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" }),
        row({ id: "3", side: "Long", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" }),
        row({ id: "4", volume: "10 Lots", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" }),
        // Athens skips 03:00–04:00 on 29 Mar 2026.
        row({ id: "5", open: "2026-03-29T03:15:00", close: "2026-03-29T05:00:00" }),
        row({ id: "6", open: "2026-11-19T10:42:00", close: "not a time" }),
      ),
      opts,
    );
    expect(rows.map((r) => r.positionId)).toEqual(["1"]);
    expect(problems.map((p) => [p.line, p.positionId, p.kind])).toEqual([
      [3, "2", "unknown-symbol"],
      [4, "3", "bad-side"],
      [5, "4", "bad-volume"],
      [6, "5", "skipped-time"],
      [7, "6", "bad-time"],
    ]);
  });

  it("a file without the export's columns can't be read", () => {
    expect(() => parseExport("Ticket,Symbol\n1,EURUSD", opts)).toThrow(/Missing columns/);
  });

  it("quoted fields with commas are one field; a byte-order mark is ignored", () => {
    const r = row({ id: "1", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" }).split(",");
    r[14] = '"Stop loss, hit"';
    const { rows, problems } = parseExport("﻿" + file(r.join(",")), opts);
    expect(problems).toEqual([]);
    expect(rows).toHaveLength(1);
  });
});

describe("groupTrades and previewImport", () => {
  const partial = row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:00:00", stop: "1.08525" });
  const final = row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", stop: "1.08525" });

  it("closes of one position make one trade; costs are positive charges", () => {
    const { trades } = groupTrades(parseExport(file(final, partial), opts).rows);
    expect(trades).toHaveLength(1);
    expect(trades[0]).toMatchObject({ direction: "short", lots: 10, gross: 2000, commission: 50, swap: 0, net: 1950, stop: { kind: "given", stop: 1.08525 } });
  });

  it("re-importing adds 0; a new close joins its trade, never a second trade", () => {
    const text = file(partial, final);
    const all = new Set(parseExport(text, opts).rows.map((r) => r.key));
    expect(previewImport(text, all, opts)).toMatchObject({ fresh: [], additions: [] });
    const onlyPartial = new Set([parseExport(file(partial), opts).rows[0]!.key]);
    const p = previewImport(text, onlyPartial, opts);
    expect(p.fresh).toEqual([]);
    expect(p.additions.map((a) => [a.trade.positionId, a.newCloses])).toEqual([["9", 1]]);
  });

  it("a stop moved to entry, or different stops between closes, needs the initial stop", () => {
    const be = row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", stop: "1.08425" });
    expect(groupTrades(parseExport(file(partial, be), opts).rows).trades[0]!.stop).toEqual({ kind: "needs-initial", fileStops: [1.08525, 1.08425] });
    const tightened = row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", stop: "1.08500" });
    expect(groupTrades(parseExport(file(partial, tightened), opts).rows).trades[0]!.stop.kind).toBe("needs-initial");
    const none = row({ id: "8", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", stop: "" });
    expect(groupTrades(parseExport(file(none), opts).rows).trades[0]!.stop).toEqual({ kind: "none" });
  });

  it("a position with lots still open is held until it is fully closed", () => {
    const text = file(partial);
    const p = previewImport(text, new Set(), { ...opts, openedLots: new Map([["9", 10]]) });
    expect(p.fresh).toEqual([]);
    expect(p.held.map((t) => [t.positionId, t.openLots])).toEqual([["9", 5]]);
    expect(previewImport(text, new Set(), opts).fresh).toHaveLength(1);
  });

  it("closes that disagree on the open are listed, not imported", () => {
    const other = row({ id: "9", volume: "5", openPrice: "1.08400", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" });
    const p = previewImport(file(partial, other), new Set(), opts);
    expect(p.trades).toEqual([]);
    expect(p.problems).toHaveLength(2);
  });

  it("a row whose Net profit doesn't add up is listed", () => {
    const off = row({ id: "7", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", net: "999.00" });
    expect(previewImport(file(off), new Set(), opts).netMismatches).toHaveLength(1);
  });
});

describe("rules-auditor fixes (27 Nov 2026)", () => {
  it("a take profit that differs between closes was moved, so it is no target", () => {
    const a = row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:00:00", target: "1.08225" });
    const b = row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", target: "1.08000" });
    expect(groupTrades(parseExport(file(a, b), opts).rows).trades[0]!.target).toBeNull();
    expect(groupTrades(parseExport(file(a), opts).rows).trades[0]!.target).toBe(1.08225);
  });

  it("a positive commission blocks its position", () => {
    const p = previewImport(file(row({ id: "9", volume: "10", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", commission: "5.00" })), new Set(), opts);
    expect(p.problems.map((x) => x.kind)).toEqual(["bad-number"]);
    expect(p.blocked).toEqual(["9"]);
  });
});

describe("rules-auditor fixes (26 Nov 2026)", () => {
  const close = (over: Partial<Parameters<typeof row>[0]> = {}) => row({ id: "9", volume: "5", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00", ...over });

  it("a bad row blocks its whole position, so a part never imports as a whole trade", () => {
    const p = previewImport(file(close({ close: "2026-11-19T11:00:00" }), close({ close: "2026-03-29T03:30:00" })), new Set(), opts);
    expect(p.fresh).toEqual([]);
    expect(p.additions).toEqual([]);
    expect(p.blocked).toEqual(["9"]);
    expect(p.problems.map((x) => x.kind)).toEqual(["skipped-time"]);
  });

  it("the same close twice in one file: the copy is left out, the position is not blocked", () => {
    const p = previewImport(file(close(), close()), new Set(), opts);
    expect(p.problems.map((x) => [x.line, x.kind])).toEqual([[3, "duplicate-row"]]);
    expect(p.blocked).toEqual([]);
    expect(p.fresh.map((t) => t.lots)).toEqual([5]);
  });

  it("a stop on some closes and none on others is a moved stop", () => {
    const { trades } = groupTrades(parseExport(file(close({ close: "2026-11-19T11:00:00" }), close({ stop: "" })), opts).rows);
    expect(trades[0]!.stop.kind).toBe("needs-initial");
  });

  it("a server time in the repeated fall-back hour can't be placed", () => {
    // Athens repeats 03:00–04:00 on 25 Oct 2026.
    const p = previewImport(file(close({ open: "2026-10-25T03:20:00", close: "2026-10-25T05:00:00" })), new Set(), opts);
    expect(p.problems.map((x) => x.kind)).toEqual(["ambiguous-time"]);
    expect(p.blocked).toEqual(["9"]);
  });

  it("more lots closed than opened is a problem, not a closed trade", () => {
    const p = previewImport(file(close(), close({ close: "2026-11-19T12:00:00" })), new Set(), { ...opts, openedLots: new Map([["9", 5]]) });
    expect(p.fresh).toEqual([]);
    expect(p.problems.map((x) => x.kind)).toEqual(["closed-more-than-opened", "closed-more-than-opened"]);
    expect(p.blocked).toEqual(["9"]);
  });

  it("closes that disagree on the open are named as such", () => {
    const p = previewImport(file(close({ close: "2026-11-19T11:00:00" }), close({ openPrice: "1.08400" })), new Set(), opts);
    expect(p.problems.map((x) => x.kind)).toEqual(["closes-disagree", "closes-disagree"]);
  });

  it("times with milliseconds are read", () => {
    const { rows, problems } = parseExport(file(close({ close: "2026-11-19T11:57:00.250" })), opts);
    expect(problems).toEqual([]);
    expect(rows[0]!.closeAt.toISOString()).toBe("2026-11-19T09:57:00.250Z");
  });
});


describe("cTrader broker mapping (#178)", () => {
  const deal = { id: "A", open: "2026-11-19T10:42:00", close: "2026-11-19T11:57:00" };
  const preview = (...lines: string[]) => previewImport(file(...lines), new Set(), opts);

  it("refuses duplicate headers even when one column is blank", () => {
    expect(() => parseExport(HEADER + ",Profit", opts)).toThrow("Duplicate columns: Profit");
  });

  it("maps an alias only when it identifies one instrument", () => {
    const csv = file(row({ ...deal, symbol: "eur/usd.RAW" }));
    expect(parseExport(csv, opts).rows[0]?.symbol).toBe("EURUSD");
    const instruments = [{ symbol: "EUR/USD" }, { symbol: "EURUSD" }];
    const p = previewImport(csv, new Set(), { ...opts, instruments });
    expect(p.problems[0]?.kind).toBe("ambiguous-symbol");
    expect(p.blocked).toEqual(["A"]);
  });

  it.each([
    { close: "2026-11-19T10:41:59" }, { volume: "0x10" }, { volume: "0.000000001" },
    { profit: "0b11" }, { commission: "Infinity" }, { stop: "-1" }, { swap: "NaN" },
  ])("blocks the whole affected position for %o", (bad) => {
    const p = preview(row(deal), row({ ...deal, ...bad }), row({ ...deal, id: "B" }));
    expect(p.blocked).toEqual(["A"]);
    expect(p.fresh.map((t) => t.positionId)).toEqual(["B"]);
  });

  it("rejects broken quoting and shifted columns", () => {
    const p = preview(row(deal) + ',"', row(deal) + ",extra", row(deal).replace("1000.00", '1""000'));
    expect(p.problems.map((r) => r.kind)).toEqual(["bad-row", "bad-row", "bad-row"]);
  });

  it("reads zero stop and target as absent and preserves fractional volume", () => {
    const p = preview(row({ ...deal, volume: "0.125", stop: "0", target: "0.00" }));
    expect(p.fresh[0]).toMatchObject({ lots: 0.125, stop: { kind: "none" }, target: null });
  });

  it("rejects fractional closes for a whole-contract instrument", () => {
    const csv = file(row({ ...deal, volume: "1.5", symbol: "ES" }));
    const p = previewImport(csv, new Set(), { ...opts, instruments: [{ symbol: "ES", sizeStep: 1 }] });
    expect(p.problems[0]?.kind).toBe("bad-volume");
  });

  it.each([{ profit: "900" }, { net: "0" }, { stop: "" }, { side: "Buy" }, { closePrice: "1.2" }])(
    "blocks a duplicate close with conflicting details %o", (change) => {
      const p = preview(row(deal), row({ ...deal, ...change }));
      expect(p.problems[0]?.kind).toBe("closes-disagree");
      expect(p.blocked).toEqual(["A"]);
      expect(p.fresh).toEqual([]);
    },
  );

  it("flags a mismatched total but computes net from signed costs just once", () => {
    const line = row({ ...deal, profit: "10", commission: "-1", swap: "0.25", net: "10" });
    const p = preview(line, line);
    expect(p.netMismatches.map((r) => r.line)).toEqual([2]);
    expect(p.fresh[0]?.net).toBe(9.25);
  });
});
