import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES } from "./fixtures";
import { CTRADER_COLUMNS, groupTrades, importedThrough18Nov, parseExport, previewImport, sampleExport } from "./import-data";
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
    expect(d.plannedR).toBeCloseTo((1.0842 - 1.0822) / (1.0852 - 1.0842), 9);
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
