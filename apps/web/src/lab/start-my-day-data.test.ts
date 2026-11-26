import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isInsideNoEntryWindow, ukInstant } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES } from "./fixtures";
import { LAB_NOW_UK, MEMO_TEMPLATE_BODY, NOTE_TEMPLATES, ritualMoonPhase, SESSION_START, sessionLength, TODAY, TODAY_STAGES, todayStages, WEEK_EVENTS } from "./start-my-day-data";

describe("Start My Day lab data", () => {
  it("the session runs 3h 36m from 07:12 to 10:48 (Ikram, 18 Nov)", () => {
    expect(sessionLength(SESSION_START, LAB_NOW_UK)).toBe("3h 36m");
  });

  it("today is 19 Nov with its one trade, net +1.95R", () => {
    expect(TODAY.rows).toHaveLength(1);
    expect(TODAY.stats.net.r).toBeCloseTo(FIXTURE_TRADES.find((t) => t.day === "19 Nov")!.r, 9);
  });

  it("the sample Core PCE at 13:30 gives no new entries 13:15–13:45; the other event has no restriction", () => {
    const [pce, other] = WEEK_EVENTS;
    expect(pce!.restriction).toMatchObject({ kind: "no-entries", from: "13:15", to: "13:45", cancelPendingAt: "13:15" });
    expect(other!.restriction).toEqual({ kind: "none" });
    expect(WEEK_EVENTS.every((e) => e.sample)).toBe(true);
  });

  it("no fixture trade falls inside a sample restriction", () => {
    for (const e of WEEK_EVENTS) {
      for (const t of FIXTURE_TRADES) {
        const [date, time] = t.openedAt.split("T") as [string, string];
        expect(isInsideNoEntryWindow(e.restriction, ukInstant({ date, time }))).toBe(false);
      }
    }
  });

  it("the memo template is audit_rubric.md §3, verbatim", () => {
    const doc = readFileSync(fileURLToPath(new URL("../../../../docs/trading/audit_rubric.md", import.meta.url)), "utf8").replace(/\r\n/g, "\n");
    const start = doc.indexOf("## 3. Pre-Market Bias Memo");
    const open = doc.indexOf("```", start) + 3;
    const close = doc.indexOf("```", open);
    expect(MEMO_TEMPLATE_BODY).toBe(doc.slice(open, close).replace(/^\n+|\n+$/g, ""));
  });

  it("the moon is full only when every stage is done (the Gate D five)", () => {
    expect([0, 1, 2, 3, 4, 5].map((done) => ritualMoonPhase(done, 5))).toEqual(["new", "crescent", "half", "half", "gibbous", "full"]);
  });

  it("the memo is the one default template for day notes", () => {
    expect(NOTE_TEMPLATES.filter((t) => t.folder === "day" && t.isDefault).map((t) => t.id)).toEqual(["memo"]);
  });
});

describe("Today: Prepare → Grade → Close (Ikram, 26 Nov)", () => {
  it("19 Nov: prepared at 07:12, its trade still to grade, not closed; the moon is a crescent", () => {
    expect(TODAY_STAGES.map((s) => [s.label, s.state, s.at])).toEqual([
      ["Prepare", "done", "07:12"],
      ["Grade", "current", null],
      ["Close", "todo", null],
    ]);
    expect(ritualMoonPhase(1, 3)).toBe("crescent");
    expect([0, 1, 2, 3].map((done) => ritualMoonPhase(done, 3))).toEqual(["new", "crescent", "half", "full"]);
  });

  it("derives each moment from the recorded day", () => {
    const day = (planning: "done" | "todo", recap: "done" | "todo") => [
      { id: "planning", state: planning, at: planning === "done" ? "06:50" : null },
      { id: "recap", state: recap, at: recap === "done" ? "17:05" : null },
    ];
    const states = (d: ReturnType<typeof day>, trades: number, ungraded: number) => todayStages(d, { trades, ungraded }).map((s) => s.state);
    expect(states(day("todo", "todo"), 0, 0)).toEqual(["current", "todo", "todo"]);
    // One trade left to grade keeps Grade open.
    expect(states(day("done", "todo"), 2, 1)).toEqual(["done", "current", "todo"]);
    expect(states(day("done", "todo"), 2, 0)).toEqual(["done", "done", "current"]);
    // A no-trade day: nothing to grade, so Grade is done once the day is closed.
    expect(states(day("done", "todo"), 0, 0)).toEqual(["done", "current", "todo"]);
    expect(states(day("done", "done"), 0, 0)).toEqual(["done", "done", "done"]);
    // Closing doesn't wait for grading; Grade then stays the open moment.
    expect(states(day("done", "done"), 1, 1)).toEqual(["done", "current", "done"]);
    expect(todayStages(day("done", "done"), { trades: 0, ungraded: 0 }).map((s) => s.at)).toEqual(["06:50", null, "17:05"]);
  });
});
