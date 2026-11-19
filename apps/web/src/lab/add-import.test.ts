import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES } from "./fixtures";
import { CTRADER_COLUMNS, groupTrades, importedThrough18Nov, parseExport, previewImport, sampleExport, splitCsvLine } from "./import-data";
import { deriveForm, EMPTY_FORM, FORM_19_NOV, FORM_MISSED, FORM_WRONG_STOP } from "./trade-entry";

const t19 = FIXTURE_TRADES.find((t) => t.day === "19 Nov")!;

describe("Add trade form (Ikram, 19 Nov 2026: live preview; required pair, fills, stop, model)", () => {
  it("the 19 Nov fills give the fixture's net, R, window and session", () => {
    const d = deriveForm(FORM_19_NOV);
    expect(d.direction).toBe("short");
    expect(d.net).toBeCloseTo(t19.net, 2);
    expect(d.r?.kind).toBe("ok");
    expect(d.r?.kind === "ok" && d.r.r).toBeCloseTo(t19.r, 9);
    expect(d.plannedR).toBeCloseTo(2, 9);
    expect(d.window).toBe("8 - 9am");
    expect(d.session).toBe("london");
    expect(d.missing).toEqual([]);
  });

  it("a stop on the profit side gives the No stop reason, no R, and blocks saving", () => {
    const d = deriveForm(FORM_WRONG_STOP);
    expect(d.stopCheck).toEqual({ ok: false, reason: "stop-on-profit-side" });
    expect(d.r?.kind).toBe("invalid-stop");
    expect(d.missing).toContain("A stop on the loss side of entry (or tick No stop)");
  });

  it("ticking No stop saves without R", () => {
    const d = deriveForm({ ...FORM_WRONG_STOP, noStop: true });
    expect(d.r?.kind).toBe("no-stop");
    expect(d.missing).toEqual([]);
  });

  it("an empty form lists every required field", () => {
    expect(deriveForm(EMPTY_FORM).missing).toEqual(["Pair", "An entry fill", "An exit fill", "Stop (or tick No stop)", "Model"]);
  });

  it("a missed trade needs a planned entry instead of fills and has no R", () => {
    const d = deriveForm(FORM_MISSED);
    expect(d.missing).toEqual([]);
    expect(d.r).toBeNull();
    expect(d.plannedR).toBeCloseTo((1.08425 - 1.08225) / (1.08525 - 1.08425), 9);
  });

  it("setups offered are the chosen model's", () => {
    expect(deriveForm(FORM_19_NOV).setups.every((s) => s.startsWith("slq "))).toBe(true);
  });
});

describe("cTrader import (format from Ikram's export, 19 Nov 2026)", () => {
  const text = sampleExport();

  it("the sample file has the export's exact columns", () => {
    expect(text.split("\n")[0]).toBe(CTRADER_COLUMNS.join(","));
  });

  it("server time is converted to UK time (November: two hours behind)", () => {
    const rows = parseExport(text);
    const r19 = rows.find((r) => r.openUk.startsWith("2026-11-19"))!;
    expect(r19.openUk).toBe("2026-11-19T08:42:00");
    expect(text).toContain("2026-11-19T10:42:00");
  });

  it("partial closes group into one trade per Position ID; costs and net come from the file", () => {
    const trades = groupTrades(parseExport(text));
    expect(trades).toHaveLength(FIXTURE_TRADES.length);
    trades.forEach((t, i) => {
      const f = FIXTURE_TRADES[i]!;
      expect(t.closes).toHaveLength(f.exits.length);
      expect(t.lots).toBeCloseTo(f.lots, 9);
      expect(t.net).toBeCloseTo(f.net, 1);
      expect(t.commission).toBeCloseTo(f.commission, 2);
    });
  });

  it("re-importing the month adds only 19 Nov; 11 trades are already in", () => {
    const p = previewImport(text, importedThrough18Nov());
    expect(p.duplicates).toHaveLength(11);
    expect(p.fresh.map((t) => t.openUk.slice(0, 10))).toEqual(["2026-11-19"]);
    expect(p.needsStop).toEqual([]);
    expect(p.netMismatches).toEqual([]);
    // Importing the same file again adds nothing.
    const all = new Set(parseExport(text).map((r) => r.key));
    expect(previewImport(text, all).fresh).toEqual([]);
  });

  it("a first import flags the six trades whose file stop was moved (breakeven or trailed)", () => {
    const p = previewImport(text, new Set());
    expect(p.fresh).toHaveLength(12);
    expect(p.needsStop.map((t) => t.openUk.slice(8, 10)).sort()).toEqual(["05", "06", "11", "12", "13", "17"]);
    // A stop-out keeps its file stop as the initial stop.
    const t18 = p.fresh.find((t) => t.openUk.startsWith("2026-11-18"))!;
    expect(t18.stop).toEqual({ kind: "given", stop: FIXTURE_TRADES.find((t) => t.day === "18 Nov")!.stop });
  });

  it("rejects a file without the export's columns", () => {
    expect(() => parseExport("Ticket,Symbol\n1,EURUSD")).toThrow(/Missing columns/);
  });
});

describe("import edge cases (rules-auditor, 19 Nov)", () => {
  const text = sampleExport();
  const rows = parseExport(text);

  it("a re-export after a partial close adds the new close to the existing trade, never a second trade", () => {
    // 5 Nov has a partial and a final close; pretend only the partial was imported.
    const t5 = groupTrades(rows).find((t) => t.openUk.startsWith("2026-11-05"))!;
    const imported = new Set([...importedThrough18Nov()].filter((k) => k !== t5.keys[1]));
    const p = previewImport(text, imported);
    expect(p.additions.map((a) => [a.trade.positionId, a.newCloses])).toEqual([[t5.positionId, 1]]);
    expect(p.fresh.map((x) => x.openUk.slice(0, 10))).toEqual(["2026-11-19"]);
  });

  it("closes with different stops need the initial stop, even if none reached entry", () => {
    const lines = text.split("\n");
    const t18 = rows.find((r) => r.openUk.startsWith("2026-11-18"))!;
    // A second close of the 18 Nov position with a tightened stop (still on the loss side).
    const tightened = lines.find((l) => l.startsWith(t18.positionId + ","))!.split(",");
    tightened[3] = "1";
    tightened[6] = "2026-11-18T10:35:00";
    tightened[12] = "1.08150";
    const p = previewImport([...lines, tightened.join(",")].join("\n"), new Set());
    expect(p.needsStop.some((x) => x.positionId === t18.positionId)).toBe(true);
  });

  it("swap is stored as a positive charge, like commission", () => {
    const one = text.split("\n").slice(0, 2);
    const cells = one[1]!.split(",");
    cells[10] = "-18.07";
    cells[11] = (Number(cells[8]) + Number(cells[9]) - 18.07).toFixed(2);
    const t = groupTrades(parseExport([one[0], cells.join(",")].join("\n")))[0]!;
    expect(t.swap).toBeCloseTo(18.07, 9);
    expect(t.net).toBeCloseTo(Number(cells[11]), 9);
  });

  it("quoted fields with commas are read as one field; bad Side or Volume is rejected", () => {
    expect(splitCsvLine('1,"1,234.56",x')).toEqual(["1", "1,234.56", "x"]);
    const header = text.split("\n")[0]!;
    const row = text.split("\n")[1]!.split(",");
    expect(() => parseExport([header, [...row.slice(0, 2), "Long", ...row.slice(3)].join(",")].join("\n"))).toThrow(/Side/);
    expect(() => parseExport([header, [...row.slice(0, 3), "10 Lots", ...row.slice(4)].join(",")].join("\n"))).toThrow(/Volume/);
  });
});

describe("Add trade edge cases (rules-auditor, 19 Nov)", () => {
  it("fills typed out of order still open on the earliest fill", () => {
    const d = deriveForm({ ...FORM_19_NOV, fills: [...FORM_19_NOV.fills].reverse() });
    expect(d.direction).toBe("short");
    expect(d.r?.kind === "ok" && d.r.r).toBeCloseTo(t19.r, 9);
  });

  it("exit lots must equal entry lots", () => {
    const fills = [FORM_19_NOV.fills[0]!, { ...FORM_19_NOV.fills[1]!, lots: 3 }];
    const d = deriveForm({ ...FORM_19_NOV, fills });
    expect(d.r).toBeNull();
    expect(d.missing).toContain("Exit lots equal to entry lots");
  });

  it("half-typed or zero prices never throw", () => {
    const fills = [{ ...FORM_19_NOV.fills[0]!, price: Number("1.08.") }, { ...FORM_19_NOV.fills[1]!, price: 0 }];
    expect(() => deriveForm({ ...FORM_19_NOV, fills, stop: 0 })).not.toThrow();
  });

  it("a missed trade ignores leftover fills and takes direction from the planned side", () => {
    const d = deriveForm({ ...FORM_MISSED, fills: FORM_19_NOV.fills, planned: { ...FORM_MISSED.planned, side: "Buy", entry: 1.08 } });
    expect(d.direction).toBe("long");
  });

  it("a target on the loss side gives no planned R", () => {
    const d = deriveForm({ ...FORM_19_NOV, target: 1.087 });
    expect(d.plannedR).toBeNull();
    expect(d.missing).toContain("A target on the profit side of entry");
  });
});
