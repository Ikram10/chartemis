/**
 * Progress Tracker lab data (design-direction §2.10; Ikram, 21 Nov 2026). Rows are shaped like
 * the `progress_rules` and `progress_checks` tables of master-plan §4. Every outcome is computed
 * from the fixtures through the core rule functions; nothing is typed in by hand.
 */

import {
  followRate,
  journalBy,
  maxLossPerDay,
  maxLossPerTrade,
  playbookMatch,
  riskCapPct,
  scoreDay,
  stopLossMatch,
  streaks,
  tradeWithinMaxLoss,
  type DayScore,
  type RuleOutcome,
} from "@chartemis/core";
import type { HeatMapCell } from "@/components/heat-map";
import { FIXTURE_TRADES, type FixtureTrade } from "./fixtures";
import { DAILY_ENTRIES, LAB_USER_ID } from "./notebook-data";
import { dailyDrawdowns } from "./reports-data";
import { LAB_NOW_UK } from "./start-my-day-data";
import { FIXTURE_TODAY } from "./system-data";
import { LAB_SETTINGS } from "./trading-settings";

export type ProgressStage = "prepare" | "trade" | "reflect";
export type RuleId = "journal-by" | "playbook-match" | "stop-loss-match" | "max-loss-trade" | "max-loss-day";

/** A `progress_rules` row: the master-plan §4 seeds. */
export interface ProgressRuleRow {
  readonly id: RuleId;
  readonly userId: string;
  readonly stage: ProgressStage;
  readonly title: string;
  readonly format: "time" | "percent" | "risk";
  /** The condition, as shown. */
  readonly condition: string;
  readonly enabled: boolean;
  /** The limit, "HH:MM" UK, for a time rule (progress_rules.limit). */
  readonly limit?: string;
  /** Where the limit comes from. */
  readonly src: string;
}

export const STAGES: readonly { id: ProgressStage; label: string }[] = [
  { id: "prepare", label: "Prepare" },
  { id: "trade", label: "Trade" },
  { id: "reflect", label: "Reflect" },
];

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
];

/** The Journal by rule's limit, from its row. */
const JOURNAL_LIMIT = PROGRESS_RULES.find((r) => r.id === "journal-by")!.limit!;

/** A `progress_checks` row: one rule on one day. */
export interface ProgressCheckRow {
  readonly userId: string;
  readonly date: string;
  readonly rule: RuleId;
  readonly outcome: RuleOutcome;
  /** The measured value behind the outcome, as shown ("07:12", "1 of 1"); null when nothing was measured or when it is money (see `pctOfBalance`). */
  readonly value: string | null;
  /** Max loss per day: the worst realised dip as % of the day's start. A % of balance, so it is masked in privacy (Q49). */
  readonly pctOfBalance?: number;
  /** Journal by 07:00: a pass with the plan first saved after 07:00 but before the first entry (Q72). */
  readonly late?: boolean;
  /** Journal by 07:00 while open: what it is due by. */
  readonly due?: "before-limit" | "before-first-entry" | null;
}

export interface ProgressDay {
  readonly date: string;
  readonly dayOfMonth: number;
  readonly label: string;
  readonly checks: readonly ProgressCheckRow[];
  readonly score: DayScore;
  readonly isToday: boolean;
  /** Mon–Fri: only these days count toward the streak. */
  readonly weekday: boolean;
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
  };
});

export const today = () => PROGRESS_DAYS.find((d) => d.isToday)!;

export interface RuleSummary {
  readonly rule: ProgressRuleRow;
  readonly today: ProgressCheckRow;
  readonly met: number;
  readonly decided: number;
  readonly rate: number | null;
  /** Current run of met days for this rule (days where it was not decided are skipped). */
  readonly streak: number;
  /** TradeZella's "average performance": the rule's measured value over the period. */
  readonly average: { readonly kind: "text"; readonly text: string } | { readonly kind: "pct-of-balance"; readonly pct: number; readonly suffix: string };
}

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
    case "max-loss-day": {
      const dd = dailyDrawdowns();
      return { kind: "pct-of-balance", pct: dd.averagePct, suffix: `avg worst dip over ${dd.days.length} days` };
    }
  }
}

export function ruleSummaries(): RuleSummary[] {
  return PROGRESS_RULES.map((rule) => {
    const outcomes = PROGRESS_DAYS.map((d) => d.checks.find((c) => c.rule === rule.id)!.outcome);
    const fr = followRate(outcomes);
    const runs = streaks(outcomes.map((o) => (o === "met" ? true : o === "missed" ? false : null)));
    return { rule, today: today().checks.find((c) => c.rule === rule.id)!, met: fr.met, decided: fr.decided, rate: fr.rate, streak: runs.current, average: averageOf(rule.id) };
  });
}

export interface ProgressSummary {
  readonly streak: { readonly current: number; readonly best: number };
  readonly perfectDays: number;
  /** Finished days with at least one rule decided (today is left out until it ends, Q62). */
  readonly scoredDays: number;
  /** Met ÷ decided over the period, 0–1. */
  readonly periodScore: number | null;
  readonly met: number;
  readonly decided: number;
}

export function progressSummary(): ProgressSummary {
  const all = PROGRESS_DAYS.flatMap((d) => d.checks.map((c) => c.outcome));
  const period = scoreDay(all);
  return {
    streak: streaks(PROGRESS_DAYS.filter((d) => d.weekday).map((d) => d.score.perfect)),
    perfectDays: PROGRESS_DAYS.filter((d) => d.score.perfect === true).length,
    scoredDays: PROGRESS_DAYS.filter((d) => d.score.perfect !== null).length,
    periodScore: period.score,
    met: period.met,
    decided: period.decided,
  };
}

/** Heat map from 31 Aug to today, valued by day score; days with nothing decided are empty (null). */
export function progressScoreHeatMap(): HeatMapCell[] {
  const byDate = new Map(PROGRESS_DAYS.map((d) => [d.date, d]));
  const cells: HeatMapCell[] = [];
  for (let d = new Date(Date.UTC(2026, 7, 31)); d <= new Date(Date.UTC(2026, 10, FIXTURE_TODAY)); d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
    const day = byDate.get(date);
    if (date < "2026-11-02") cells.push({ date, value: null, label: `${label}: before the account start` });
    else if (!day || day.score.score === null) cells.push({ date, value: null, label: `${label}: no rules scored` });
    else cells.push({ date, value: day.score.score, label: `${label}: ${day.score.met} of ${day.score.decided} rules met${day.score.open ? `, ${day.score.open} open` : ""}` });
  }
  return cells;
}
