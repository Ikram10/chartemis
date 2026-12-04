import { describe, expect, it } from "vitest";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { BT_SESSIONS } from "@/lab/backtest-data";
import { homeView, rangeLabel, sessionView } from "./view";

describe("the live Backtesting views on the lab's sessions (6B-i)", () => {
  const home = homeView(LAB_BACKTEST, LAB_BT_BASE);

  it("each session's row has the approved 6A figures (fixtures.md \"Backtest\")", () => {
    for (const lab of BT_SESSIONS) {
      const live = home.sessions.find((s) => s.id === lab.id)!;
      expect(live.figures).toEqual(lab.figures);
      expect([live.trades, live.toGrade, live.discretionary]).toEqual([lab.trades, lab.toGrade, lab.discretionary]);
    }
  });

  it("has no headline mixing models and rule sets until the cohorts (6C)", () => {
    expect(home.hero).toBeNull();
  });

  it("counts discretionary and ungraded trades apart, and links the first to grade", () => {
    expect(home.discretionary.trades).toBe(LAB_BACKTEST.trades.filter((t) => t.snapshot?.discretionary).length);
    expect(home.notGraded).toBe(LAB_BACKTEST.trades.filter((t) => !t.snapshot).length);
    expect(home.notGradedHref).toBe(`${LAB_BT_BASE}/mar`);
  });

  it("describes a session with its range and sizing", () => {
    expect(sessionView(LAB_BACKTEST, "mar", LAB_BT_BASE)!.description).toContain("market 2–20 Mar 2026");
    expect(rangeLabel("2025-12-20", "2026-01-09")).toBe("20 Dec 2025–9 Jan 2026");
  });
});
