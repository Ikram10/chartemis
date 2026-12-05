import { readFileSync } from "node:fs";
import { NOTE_TEMPLATE_LIBRARY } from "@chartemis/core";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resultOf } from "@/components/result-badge";
import { MASK } from "@/lib/view-mode";
import { FIXTURE_SECTIONS } from "./fixture-review";
import { FIXTURE_SUMMARY, FIXTURE_TRADES } from "./fixtures";
import { DAILY_ENTRIES, dayStrip, folderCounts, isFinished, JOURNALED_DAYS, NOTES, notesIn, reviewLevels, searchNotes, tradeOf, tradeResult, tradeStrip } from "./notebook-data";
import { dayResult } from "./reports-data";
import { NOTE_TEMPLATES, REVIEW_TEMPLATE_BODY, RUBRIC_REVIEW_TEMPLATE_BODY } from "./start-my-day-data";
import { amountsOf, tradePage, TRADE_PAGES } from "./trade-page-data";

const doc = readFileSync(fileURLToPath(new URL("../../../../docs/trading/audit_rubric.md", import.meta.url)), "utf8").replace(/\r\n/g, "\n");
const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
const tally = (rs: readonly number[]) => ({
  wins: rs.filter((r) => resultOf(r) === "win").length,
  breakevens: rs.filter((r) => resultOf(r) === "breakeven").length,
  losses: rs.filter((r) => resultOf(r) === "loss").length,
});
const isoOf = (day: string) => `2026-11-${day.split(" ")[0]!.padStart(2, "0")}`;
const rsOn = (date: string) => FIXTURE_TRADES.filter((t) => isoOf(t.day) === date).map((t) => t.r);
const t19 = FIXTURE_TRADES.find((t) => t.day === "19 Nov")!;

describe("notebook rows and counts", () => {
  it("every count comes from the rows: 13 trade notes, 14 day journals (today open), 13 sample recaps", () => {
    const c = folderCounts();
    expect(c["trade-notes"]).toBe(TRADE_PAGES.length);
    expect(c["trade-notes"]).toBe(13);
    expect(c["daily-journal"]).toBe(DAILY_ENTRIES.length);
    expect(c["daily-journal"]).toBe(14);
    // The streak counts finished days only (Q8): today's open journal is not one.
    expect(DAILY_ENTRIES.filter(isFinished)).toHaveLength(FIXTURE_SUMMARY.journalingStreakDays);
    expect(JOURNALED_DAYS).toHaveLength(FIXTURE_SUMMARY.journalingStreakDays);
    expect(c["sessions-recap"]).toBe(DAILY_ENTRIES.filter(isFinished).length);
    expect(c.all).toBe(NOTES.length);
    expect(c.all).toBe(40);
    expect(c.favorites).toBe(0);
    expect(c.trash).toBe(0);
    expect(c["my-notes"]).toBe(0);
  });

  it("every row carries the user id; day and recap notes are marked as samples", () => {
    expect(NOTES.every((n) => n.userId === "lab-user")).toBe(true);
    expect(notesIn("sessions-recap").every((n) => n.sample)).toBe(true);
    expect(notesIn("daily-journal").every((n) => n.sample)).toBe(true);
    expect(notesIn("trade-notes").some((n) => n.sample)).toBe(false);
    expect(DAILY_ENTRIES.every((e) => "finishedAt" in e && "planDoneAt" in e)).toBe(true);
  });

  it("19 Nov: an empty draft trade note, an open day journal (plan done 07:12), no recap yet", () => {
    const today = NOTES.filter((n) => n.date === "2026-11-19");
    expect(today.map((n) => [n.folderId, n.body.kind])).toEqual([
      ["trade-notes", "empty"],
      ["daily-journal", "template"],
    ]);
    const entry = DAILY_ENTRIES.find((e) => e.date === "2026-11-19")!;
    expect(entry).toMatchObject({ finishedAt: null, planDoneAt: "2026-11-19T07:12" });
  });

  it("4 and 10 Nov are journaled days with no trades", () => {
    for (const date of ["2026-11-04", "2026-11-10"]) {
      expect(notesIn("daily-journal").some((n) => n.date === date)).toBe(true);
      expect(dayStrip(date, "r")).toMatchObject({ trades: 0, result: null, hero: null });
    }
  });
});

describe("notebook figures reproduce the fixture month", () => {
  const noteRs = notesIn("trade-notes")
    .filter((n) => n.body.kind === "review")
    .map(tradeOf)
    .filter((t) => t !== undefined && !t.outsideMonth)
    .map((t) => amountsOf(t!).r);

  it("trade-note nets: the 11 reviewed trades are the month less 19 Nov (+8.62R, 4 W / 3 BE / 4 L)", () => {
    expect(noteRs).toHaveLength(11);
    expect(sum(noteRs)).toBeCloseTo(FIXTURE_SUMMARY.netR - t19.r, 2);
    expect(sum(noteRs)).toBeCloseTo(8.62, 2);
    expect(tally(noteRs)).toEqual({ wins: 4, breakevens: 3, losses: 4 });
    // With 19 Nov the notes give the fixtures.md Derived line.
    const all = [...noteRs, t19.r];
    expect(sum(all)).toBeCloseTo(FIXTURE_SUMMARY.netR, 2);
    expect(tally(all)).toEqual({ wins: FIXTURE_SUMMARY.wins, breakevens: FIXTURE_SUMMARY.breakevens, losses: FIXTURE_SUMMARY.losses });
  });

  it("day-strip W / BE / L and nets add up to the trade notes", () => {
    const days = DAILY_ENTRIES.filter(isFinished).map((e) => e.date);
    const strips = days.map((d) => dayStrip(d, "r"));
    expect(sum(strips.map((s) => s.wins))).toBe(4);
    expect(sum(strips.map((s) => s.breakevens))).toBe(3);
    expect(sum(strips.map((s) => s.losses))).toBe(4);
    expect(sum(days.map((d) => sum(rsOn(d))))).toBeCloseTo(sum(noteRs), 9);
  });

  it("the day result is the ±0.1R rule on the summed net R (Q46)", () => {
    for (const d of notesIn("daily-journal")) {
      const rs = rsOn(d.date);
      expect(dayStrip(d.date, "r").result).toBe(rs.length ? dayResult(rs) : null);
    }
    expect(dayStrip("2026-11-06", "r").result).toBe("breakeven");
  });

  it("Q46 on synthetic days: two breakeven trades can make a winning day; exactly ±0.1R is breakeven", () => {
    expect(dayResult([0.06, 0.06])).toBe("win");
    expect(dayResult([-0.06, -0.06])).toBe("loss");
    expect(dayResult([0.05, 0.05])).toBe("breakeven");
    expect(dayResult([-0.05, -0.05])).toBe("breakeven");
    expect(dayResult([1.2, -1.15])).toBe("breakeven");
  });
});

describe("privacy (Q49): money and size never leave the data layer", () => {
  it("lots, commission, gross and Net ROI are masked in the trade strip; R and pips stay", () => {
    for (const t of TRADE_PAGES) {
      const strip = tradeStrip(t, "privacy");
      const value = (label: string) => strip.figures.find((f) => f.label === label)!.value;
      expect(value("Lots")).toBe(MASK);
      expect(value("Commission")).toBe(MASK);
      expect(value("Gross P&L")).toBe(MASK);
      expect([MASK, "—"]).toContain(value("Net ROI"));
      // R stays visible: the hero is net R, or the Net R figure when there is no R (12 Oct: "No R").
      expect(strip.hero.value).toMatch(/R$|pips$/);
      expect(value("Gross pips")).toMatch(/pips$/);
      expect(strip.hero.value).not.toMatch(/\$/);
      expect(strip.figures.some((f) => f.label === "Net R")).toBe(strip.hero.unit !== "R");
      expect(strip.figures.map((f) => f.value).join(" ")).not.toMatch(/\$|%/);
    }
  });

  it("lots show unmasked outside privacy, so the mask above is real", () => {
    expect(tradeStrip(tradePage("18-nov")!, "r").figures.find((f) => f.label === "Lots")!.value).toMatch(/^\d+\.\d{2}$/);
  });

  it("the day strip masks lots and gross in privacy", () => {
    const s = dayStrip("2026-11-18", "privacy");
    expect(s.figures.find((f) => f.label === "Lots")!.value).toBe(MASK);
    expect(s.figures.find((f) => f.label === "Gross P&L")!.value).toBe(MASK);
    expect(s.hero!.value).toMatch(/R$/);
  });

  it("Net ROI is net ÷ balance before the trade and says so (Q30)", () => {
    const t = tradePage("18-nov")!;
    const roi = tradeStrip(t, "r").figures.find((f) => f.label === "Net ROI")!;
    expect(roi.value).toBe(`−${Math.abs((t.net / t.balanceBefore!) * 100).toFixed(2)}%`);
    expect(roi.hint).toMatch(/balance before the trade/);
  });
});

describe("12 Oct: stop and target from the trade fields only", () => {
  const t = tradePage("12-oct")!;
  it("the review reads the fields; the note's own levels are a flagged legacy line", () => {
    const levels = reviewLevels(t);
    expect(levels.stop).toBeNull();
    expect(levels.target).toBe(t.targetField);
    expect(levels.target).toBe(1.12118);
    expect(levels.legacy).toEqual({ stop: 1.11979, target: 1.1209, issues: ["note-stop-not-on-trade", "note-target-differs"] });
  });
  it("its strip has no R and falls back to $ in R mode, pips in privacy", () => {
    expect(tradeStrip(t, "r").hero.value).toMatch(/^\+\$/);
    expect(tradeStrip(t, "privacy").hero.value).toMatch(/pips$/);
  });
  it("in % mode it shows $, not a % of an account it was never in", () => {
    expect(tradeResult(t, "percent")).toMatchObject({ unit: "$" });
    expect(tradeResult(t, "percent").value).toMatch(/^\+\$/);
    expect(tradeResult(tradePage("18-nov")!, "percent").unit).toBe("% of starting balance");
  });
  it("a fixture trade has no legacy levels", () => {
    expect(reviewLevels(tradePage("18-nov")!).legacy).toBeNull();
  });
});

describe("search", () => {
  it("finds notes by pair, model or setup", () => {
    const usdcad = searchNotes("usd/cad", NOTES).map((n) => n.date);
    expect([...usdcad].sort()).toEqual(["2026-11-02", "2026-11-06", "2026-11-12", "2026-11-17"]);
    // SLQ: 2, 3, 9, 11, 16, 19 Nov and 12 Oct.
    expect(searchNotes("slq", notesIn("trade-notes"))).toHaveLength(7);
    expect(searchNotes("", NOTES)).toHaveLength(NOTES.length);
  });
});

describe("templates come from the rubric (audit_rubric §1–§3)", () => {
  it("the full review template is §2, with only its TradeZella heading renamed (Q151)", () => {
    const sec = doc.slice(doc.indexOf("## 2. Trade Review Template"), doc.indexOf("## 3."));
    const verbatim = sec.slice(sec.indexOf("```\n") + 4, sec.lastIndexOf("\n```")).replace(/^\n+|\n+$/g, "");
    expect(verbatim).toContain("\nTradeZella Tags:\n");
    expect(RUBRIC_REVIEW_TEMPLATE_BODY).toBe(verbatim.replace("\nTradeZella Tags:\n", "\nTags:\n"));
  });
  it("no offered template carries TradeZella copy (non-negotiable 5)", () => {
    for (const t of NOTE_TEMPLATE_LIBRARY) expect(t.body).not.toMatch(/tradezella|zella/i);
  });
  it("the star table's star names match §1 and §2", () => {
    // The star table is Ikram's own template text (audit_rubric §2), numerals and all; the app's screens name sections (V1.1 P1-1).
    const NUMERALS = ["I", "II", "III", "IV", "V"];
    for (const s of FIXTURE_SECTIONS) {
      expect(doc).toContain(`⭐ ${s.star} — ${s.title}`);
      expect(RUBRIC_REVIEW_TEMPLATE_BODY).toContain(`⭐ ${s.star} ${s.title}:`);
      expect(REVIEW_TEMPLATE_BODY).toContain(`${NUMERALS[s.star - 1]} · ${s.title}:`);
    }
  });
  it("each folder has exactly one default template", () => {
    for (const folder of ["day", "trade"] as const) expect(NOTE_TEMPLATES.filter((t) => t.folder === folder && t.isDefault)).toHaveLength(1);
  });
});
