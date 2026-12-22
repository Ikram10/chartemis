import { scoreDay, type RuleOutcome } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import type { ProgressDay, RuleId } from "./view";
import { dayState, ruleMarks } from "./view";

const IDS: RuleId[] = ["journal-by", "playbook-match", "stop-loss-match"];
const day = (date: string, outcomes: RuleOutcome[]): ProgressDay => ({
  date,
  label: date,
  checks: outcomes.map((outcome, i) => ({ date, rule: IDS[i]!, outcome, value: null })),
  score: scoreDay(outcomes),
  isToday: false,
  weekday: true,
  journaled: true,
  traded: true,
});

describe("dayState (the Progress history's marks)", () => {
  it.each<[string, RuleOutcome[], ReturnType<typeof dayState>]>([
    ["every decided check met", ["met", "met", "not-applicable"], "completed"],
    ["some met, some missed", ["met", "missed", "met"], "partial"],
    ["every decided check missed", ["missed", "not-recorded"], "missed"],
    ["a check still open, whatever is decided", ["met", "open"], "open"],
    ["a miss with a check still open stays open", ["missed", "open"], "open"],
    ["nothing decided", ["not-applicable", "not-recorded"], "none"],
  ])("%s", (_, outcomes, state) => expect(dayState(day("2026-11-19", outcomes))).toBe(state));

  it("no scored day: nothing to score", () => expect(dayState(undefined)).toBe("none"));
});

describe("ruleMarks (a rule's last decided days)", () => {
  const days = [day("2026-11-16", ["met"]), day("2026-11-17", ["not-applicable"]), day("2026-11-18", ["missed"]), day("2026-11-19", ["open"])];
  it("keeps decided days only, oldest first", () =>
    expect(ruleMarks(days, "journal-by")).toEqual([
      { date: "2026-11-16", label: "2026-11-16", met: true },
      { date: "2026-11-18", label: "2026-11-18", met: false },
    ]));
  it("keeps the newest when there are more than it shows", () => expect(ruleMarks(days, "journal-by", 1).map((m) => m.date)).toEqual(["2026-11-18"]));
  it("a rule that was never decided has none", () => expect(ruleMarks(days, "playbook-match")).toEqual([]));
});
