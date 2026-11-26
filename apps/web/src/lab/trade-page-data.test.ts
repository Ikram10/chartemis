import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deriveWindow, TZ_UK, zonedWallTimeToUtc, checkTags, TAG_LIBRARY_TEMPLATE } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES } from "./fixtures";
import { TEMPLATE_KEY_OF } from "./fixture-review";
import { libraryTagId } from "./fixture-tags";
import { amountsOf, FIXTURE_TAGS, TRADE_PAGES, tradePage } from "./trade-page-data";
import { LAB_SETTINGS } from "./trading-settings";

const doc = readFileSync(fileURLToPath(new URL("../../../../docs/design/fixtures.md", import.meta.url)), "utf8");
const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);
const month = TRADE_PAGES.filter((t) => !t.outsideMonth);

describe("Trade page data, fixture month", () => {
  it("has one page per fixture trade, plus 12 Oct first", () => {
    expect(TRADE_PAGES[0]!.slug).toBe("12-oct");
    expect(month.map((t) => t.day)).toEqual(FIXTURE_TRADES.map((t) => t.day));
  });

  it("closing fills add up to the trade's lots and gross P&L", () => {
    for (const t of month) {
      const [open, ...closes] = t.executions;
      expect(open!.lots, t.day).toBe(t.lots);
      expect(sum(closes.map((c) => c.lots)), t.day).toBeCloseTo(t.lots, 9);
      expect(sum(closes.map((c) => c.gross ?? 0)), t.day).toBeCloseTo(t.gross, 1);
    }
  });

  it("running P&L starts at minus the costs and ends at the net (design-direction §3)", () => {
    for (const t of TRADE_PAGES) {
      expect(t.running[0]!.usd, t.day).toBe(-t.commission);
      expect(t.running.at(-1)!.usd, t.day).toBeCloseTo(t.net, 1);
      expect(t.running.at(-1)!.pips, t.day).toBeCloseTo(t.pips, 6);
    }
  });

  it("R is the fixture R (computeR, net of costs)", () => {
    for (const [i, t] of month.entries()) {
      expect(t.rResult.kind).toBe("ok");
      expect(amountsOf(t).r, t.day).toBeCloseTo(FIXTURE_TRADES[i]!.r, 12);
    }
  });

  it("planned R is the model's minimum reward: 2R SLQ, 5R SMC", () => {
    for (const t of month) expect(t.plannedR, t.day).toBeCloseTo(t.model === "SLQ" ? 2 : 5, 6);
  });

  it("every trade's tags pass the tag library's checks for its model (derived and Model tags aside)", () => {
    for (const t of TRADE_PAGES) {
      const tagged = t.tags.filter((g) => g.category !== "model").map((g) => ({ ...g, id: libraryTagId(g.category, g.value) }));
      // Only Execution Window and Session have no library tag: they are derived from the open time.
      expect(tagged.filter((g) => g.id === null).map((g) => g.category).sort(), t.day).toEqual(["executionWindow", "session"]);
      const ids = tagged.flatMap((g) => (g.id === null ? [] : [g.id]));
      expect(checkTags(TAG_LIBRARY_TEMPLATE, TEMPLATE_KEY_OF[t.model], ids), t.day).toEqual([]);
    }
  });

  it("the tag rows match the fixtures.md Tags table", () => {
    for (const t of month) {
      const row = FIXTURE_TAGS[t.day]!;
      const cell = (v?: readonly string[] | string) => (v === undefined || (Array.isArray(v) && v.length === 0) ? "–" : [v].flat().map((x) => `\`${x}\``).join(", "));
      const line = `| ${t.day} | ${t.model} | ${cell(row.context)} | ${cell(row.trend)} | ${cell(row.poi)} | ${cell(row.pd)} | ${cell(row.news)} | ${cell(row.mistakes)} |`;
      expect(doc, t.day).toContain(line);
    }
  });
});

describe("Trade page data, 12 Oct data-integrity trade", () => {
  const t = tradePage("12-oct")!;

  it("rejects the stop field (= entry): no R, a reason instead", () => {
    expect(t.rResult).toEqual({ kind: "invalid-stop", reason: "stop-equals-entry" });
    expect(amountsOf(t).hasR).toBe(false);
    expect(t.plannedR).toBeNull();
  });

  it("flags MFE below the exit as a data-quality issue", () => {
    expect(t.excursion?.issues).toEqual(["mfe-worse-than-exit", "mfe-worse-than-entry"]);
  });

  it("keeps fixtures.md's money: gross $1,120, commission $80, net $1,040, 7.0 pips", () => {
    expect(t.gross).toBe(1120);
    expect(t.net).toBe(1040);
    expect(t.pips).toBeCloseTo(7, 9);
  });

  it("07:17 UK derives the 7 - 8am window and the London session (Ikram, 18 Nov 2026)", () => {
    expect(deriveWindow(zonedWallTimeToUtc(2026, 10, 12, 7, 17, TZ_UK), LAB_SETTINGS)).toBe(t.window);
    expect(t.session).toBe("london");
  });
});
