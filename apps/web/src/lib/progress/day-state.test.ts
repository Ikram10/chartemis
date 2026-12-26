import { scoreDay, type RuleOutcome } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import type { ProgressDay, RuleId } from "./view";
import { dayState } from "./view";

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
