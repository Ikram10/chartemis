/**
 * Progress Tracker lab data (design-direction §2.10; Ikram, 21 Nov 2026). Rows are shaped like
 * the `progress_rules` and `progress_checks` tables of master-plan §4. Every outcome is computed
 * from the fixtures through the core rule functions; nothing is typed in by hand.
 */

import {
  dayClosed,
  journalBy,
  maxLossPerDay,
  maxLossPerTrade,
  playbookMatch,
  riskCapPct,
  scoreDay,
  stopLossMatch,
  tradeWithinMaxLoss,
  type RuleOutcome,
} from "@chartemis/core";
import type { HeatMapCell } from "@/components/heat-map";
import {
  closedShare,
  progressHeatMap,
  progressSummary as sharedSummary,
  ruleSummaries as sharedSummaries,
  STAGES,
  type ProgressCheckRow as SharedCheck,
  type ProgressDay as SharedDay,
  type ProgressRuleRow as SharedRule,
  type ProgressStage,
  type ProgressSummary,
  type ProgressView,
  type RuleId,
  type RuleSummary,
} from "@/lib/progress/view";
import { FIXTURE_TRADES, type FixtureTrade } from "./fixtures";
import { DAILY_ENTRIES, LAB_USER_ID } from "./notebook-data";
import { dailyDrawdowns } from "./reports-data";
import { LAB_NOW_UK } from "./start-my-day-data";
import { FIXTURE_TODAY } from "./system-data";
import { LAB_SETTINGS } from "./trading-settings";

export { STAGES };
export type { ProgressStage, ProgressSummary, RuleId, RuleSummary };

/** A `progress_rules` row: the master-plan §4 seeds (the shared row, plus the lab user's id). */
export interface ProgressRuleRow extends SharedRule {
  readonly userId: string;
}

export const PROGRESS_RULES: readonly ProgressRuleRow[] = [
  { id: "journal-by", userId: LAB_USER_ID, stage: "prepare", title: "Journal by 07:00", format: "time", limit: "07:00", condition: "Plan saved by 07:00, or late but before the first entry", enabled: true, src: "master-plan §4 seed" },
  { id: "playbook-match", userId: LAB_USER_ID, stage: "trade", title: "Playbook match", format: "percent", condition: "100% of trades have a model", enabled: true, src: "master-plan §4 seed" },
  { id: "stop-loss-match", userId: LAB_USER_ID, stage: "trade", title: "Stop-loss match", format: "percent", condition: "100% of trades have a stop", enabled: true, src: "master-plan §4 seed; design-direction §3" },
  { id: "max-loss-trade", userId: LAB_USER_ID, stage: "trade", title: "Max loss per trade", format: "risk", condition: "Risk ≤ 1% and loss ≤ planned risk + costs", enabled: true, src: "master-plan §4 seed; Ikram, 21 Nov 2026" },
  {
    id: "max-loss-day",
    userId: LAB_USER_ID,
    stage: "trade",
    title: "Max loss per day",
    format: "percent",
    condition: `Realised loss within ${LAB_SETTINGS.risk.dailyStopPct}% of the day's start`,
    enabled: true,
    src: "risk_management.md §3 (the London/NY FX template)",
  },
  { id: "day-closed", userId: LAB_USER_ID, stage: "reflect", title: "Day closed", format: "closed", condition: "Day closed on Today → Close, the same day", enabled: true, src: "Audit P1-3 (Ikram, 9 Dec 2026)" },
];

/** The Journal by rule's limit, from its row. */
const JOURNAL_LIMIT = PROGRESS_RULES.find((r) => r.id === "journal-by")!.limit!;

/** One rule on one day (the shared row, plus the lab user's id). */
export interface ProgressCheckRow extends SharedCheck {
  readonly userId: string;
}

export interface ProgressDay extends SharedDay {
  readonly dayOfMonth: number;
  readonly checks: readonly ProgressCheckRow[];
}

const iso = (dom: number) => `2026-11-${String(dom).padStart(2, "0")}`;
const domOf = (t: FixtureTrade) => Number(t.day.split(" ")[0]);
const minus = (n: number, digits = 1) => `${n < 0 ? "−" : ""}${Math.abs(n).toFixed(digits)}`;

const isWeekday = (dom: number) => {
  const wd = new Date(Date.UTC(2026, 10, dom)).getUTCDay();
  return wd >= 1 && wd <= 5;
};
const TRADE_DAYS = new Set(FIXTURE_TRADES.map(domOf));
/** Mon–Fri from the month's first trading day (2 Nov) to today, plus any weekend day with a trade (its trade rules still apply). */
const SCORED_DAYS: readonly number[] = Array.from({ length: FIXTURE_TODAY - 1 }, (_, i) => i + 2).filter((dom) => isWeekday(dom) || TRADE_DAYS.has(dom));

function dayChecks(dom: number): ProgressCheckRow[] {
  const date = iso(dom);
  const trades = FIXTURE_TRADES.filter((t) => domOf(t) === dom);
  const entry = DAILY_ENTRIES.find((e) => e.date === date);
  // The plan's first-saved time (Q72: never the last edit). The fixtures record it for today only.
  const planTime = entry?.planDoneAt ? entry.planDoneAt.slice(11, 16) : null;
  const firstEntry = trades.length ? [...trades.map((t) => t.time)].sort()[0]! : null;
  const drawdown = dailyDrawdowns().days.find((d) => d.day === trades[0]?.day);
  const isToday = dom === FIXTURE_TODAY;
  const check = (rule: RuleId, outcome: RuleOutcome, value: string | null, pctOfBalance?: number): ProgressCheckRow => ({
    userId: LAB_USER_ID,
    date,
    rule,
    outcome,
    value,
    ...(pctOfBalance === undefined ? {} : { pctOfBalance }),
  });
  // The fixture month never reaches the −5% drawdown trigger and has no discretion trade, so every cap is 1% (tested).
  const lossInputs = trades.map((t) => ({
    net: t.net,
    risk: t.risk,
    commission: t.commission,
    swap: 0,
    riskPct: (t.risk / (t.balanceAfter - t.net)) * 100,
    // Reduced risk needs the running drawdown state and its reset rule (open question 3); the fixtures never reach −5%.
    capPct: riskCapPct({ discretion: !t.model, reducedRisk: false }, LAB_SETTINGS.risk),
  }));
  return [
    (() => {
      const j = journalBy({ planFirstSavedAt: planTime, firstEntryAt: firstEntry, dayClosed: !isToday, now: isToday ? LAB_NOW_UK : undefined, recorded: isToday, limit: JOURNAL_LIMIT });
      return { ...check("journal-by", j.outcome, planTime ? `${planTime}${j.late ? " · late" : ""}` : null), late: j.late, due: j.due };
    })(),
    check("playbook-match", playbookMatch(trades.map((t) => ({ model: t.model }))), trades.length ? `${trades.length} of ${trades.length}` : null),
    check(
      "stop-loss-match",
      stopLossMatch(trades.map((t) => ({ direction: t.direction === "Long" ? "long" : "short", entry: t.entry, stop: t.stop }))),
      trades.length ? `${trades.length} of ${trades.length}` : null,
    ),
    check("max-loss-trade", maxLossPerTrade(lossInputs), trades.length ? `${lossInputs.filter((t) => tradeWithinMaxLoss(t) === true).length} of ${lossInputs.filter((t) => tradeWithinMaxLoss(t) !== null).length}` : null),
    check("max-loss-day", maxLossPerDay(drawdown ? drawdown.pct : null, !isToday, LAB_SETTINGS.risk.dailyStopPct), null, drawdown?.pct),
    check(
      "day-closed",
      dayClosed({ journaled: !!entry?.finishedAt, dayOver: !isToday, traded: trades.length > 0, planned: planTime !== null }),
      null,
    ),
  ];
}

export const PROGRESS_DAYS: readonly ProgressDay[] = SCORED_DAYS.map((dom) => {
  const checks = dayChecks(dom);
  return {
    date: iso(dom),
    dayOfMonth: dom,
    label: new Date(Date.UTC(2026, 10, dom)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }),
    checks,
    score: scoreDay(checks.map((c) => c.outcome)),
    isToday: dom === FIXTURE_TODAY,
    weekday: isWeekday(dom),
    journaled: DAILY_ENTRIES.some((e) => e.date === iso(dom) && e.finishedAt !== null),
    traded: TRADE_DAYS.has(dom),
  };
});

export const today = () => PROGRESS_DAYS.find((d) => d.isToday)!;

const loss = (t: FixtureTrade) => t.r < -0.1;

function averageOf(id: RuleId): RuleSummary["average"] {
  const trades = FIXTURE_TRADES;
  switch (id) {
    case "journal-by": {
      // The value may carry " · late"; the average uses the first-saved time only.
      const times = PROGRESS_DAYS.map((d) => d.checks.find((c) => c.rule === id)!.value).filter((v): v is string => v !== null).map((v) => v.slice(0, 5));
      if (!times.length) return { kind: "text", text: "Not recorded" };
      const mins = times.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))).reduce((a, b) => a + b, 0) / times.length;
      const m = Math.round(mins);
      return { kind: "text", text: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")} (${times.length} ${times.length === 1 ? "day" : "days"})` };
    }
    case "playbook-match":
      return { kind: "text", text: `${Math.round((trades.filter((t) => t.model).length / trades.length) * 100)}% of ${trades.length} trades` };
    case "stop-loss-match":
      return { kind: "text", text: `${Math.round((trades.filter((t) => t.stop).length / trades.length) * 100)}% of ${trades.length} trades` };
    case "max-loss-trade": {
      const losses = trades.filter(loss);
      if (!losses.length) return { kind: "text", text: "No losses" };
      const avg = losses.reduce((a, t) => a + t.r, 0) / losses.length;
      return { kind: "text", text: `avg loss ${minus(avg, 2)}R (${losses.length} trades)` };
    }
    case "day-closed":
      return closedShare(PROGRESS_DAYS);
    case "max-loss-day": {
      const dd = dailyDrawdowns();
      return { kind: "pct-of-balance", pct: dd.averagePct, suffix: `avg worst dip over ${dd.days.length} days` };
    }
  }
}

const AVERAGES = (): Record<RuleId, RuleSummary["average"]> => ({
  "journal-by": averageOf("journal-by"),
  "playbook-match": averageOf("playbook-match"),
  "stop-loss-match": averageOf("stop-loss-match"),
  "max-loss-trade": averageOf("max-loss-trade"),
  "max-loss-day": averageOf("max-loss-day"),
  "day-closed": averageOf("day-closed"),
});

export const ruleSummaries = (): RuleSummary[] => sharedSummaries(PROGRESS_RULES, PROGRESS_DAYS, today(), AVERAGES());

export const progressSummary = (): ProgressSummary => sharedSummary(PROGRESS_DAYS);

/** Heat map from 31 Aug to today, valued by day score; days with nothing decided are empty (null). */
export const progressScoreHeatMap = (): HeatMapCell[] => progressHeatMap(PROGRESS_DAYS, "2026-08-31", iso(FIXTURE_TODAY), "2026-11-02", "before the account start");

/** The lab's Progress screen: the fixture month through the shared builders. */
export const labProgressView = (): ProgressView => ({
  rules: PROGRESS_RULES,
  days: PROGRESS_DAYS,
  today: today(),
  summaries: ruleSummaries(),
  summary: progressSummary(),
  heatMap: progressScoreHeatMap(),
  periodLabel: "Nov 2026",
  editHref: "/lab/progress/edit",
  footnote: "Journal by 07:00 has no recorded plan times before today, so only today counts.",
});

/** The marks sample's changed days: what a mixed month looks like. The fixture month itself kept every decided check. */
const SAMPLE_OUTCOMES: Readonly<Record<string, (outcome: RuleOutcome, index: number) => RuleOutcome>> = {
  // One check missed on the 5th and 13th, all of them on the 11th, nothing to score on the 16th.
  "2026-11-05": (o, i) => (i === 1 ? "missed" : o),
  "2026-11-11": (o) => (o === "met" ? "missed" : o),
  "2026-11-13": (o, i) => (i === 5 ? "missed" : o),
  "2026-11-16": () => "not-applicable",
};

/** Sample days for the Progress preview's marks (`/lab/progress/states`): not the fixture month's figures. */
export function labProgressStatesView(): ProgressView {
  const sample = PROGRESS_DAYS.map((d) => {
    const change = SAMPLE_OUTCOMES[d.date];
    if (!change) return d;
    const checks = d.checks.map((c, i) => ({ ...c, outcome: change(c.outcome, i) }));
    return { ...d, checks, score: scoreDay(checks.map((c) => c.outcome)) };
  });
  const none = { kind: "text", text: "Sample days" } as const;
  const averages: Record<RuleId, RuleSummary["average"]> = { "journal-by": none, "playbook-match": none, "stop-loss-match": none, "max-loss-trade": none, "max-loss-day": none, "day-closed": none };
  return {
    ...labProgressView(),
    days: sample,
    today: sample.find((d) => d.isToday)!,
    summaries: sharedSummaries(PROGRESS_RULES, sample, sample.find((d) => d.isToday)!, averages),
    summary: sharedSummary(sample),
    heatMap: progressHeatMap(sample, "2026-08-31", iso(FIXTURE_TODAY), "2026-11-02", "before the account start"),
    footnote: "Sample days, to show every mark.",
  };
}
