import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { isInsideNoEntryWindow, ukInstant } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES } from "./fixtures";
import { LAB_NOW_UK, MEMO_TEMPLATE_BODY, NOTE_TEMPLATES, ritualMoonPhase, SESSION_START, sessionLength, TODAY, WEEK_EVENTS } from "./start-my-day-data";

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

  it("the ritual moon is full only when all five stages are done", () => {
    expect([0, 1, 2, 3, 4, 5].map((done) => ritualMoonPhase(done, 5))).toEqual(["new", "crescent", "half", "half", "gibbous", "full"]);
  });

  it("the memo is the one default template for day notes", () => {
    expect(NOTE_TEMPLATES.filter((t) => t.folder === "day" && t.isDefault).map((t) => t.id)).toEqual(["memo"]);
  });
});
