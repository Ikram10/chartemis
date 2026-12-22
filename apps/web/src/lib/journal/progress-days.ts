/**
 * Your Progress days (4D-i), worked out on read (Ikram, 27 Nov: nothing stored): each day's journal,
 * its live trades and your accounts' realised balances, through core `dayChecks`. Pure, so it is
 * tested without a database.
 *
 * - A day is a date in your zone; a trade belongs to the day it OPENED (the rules judge the entry:
 *   Journal by compares the plan with the first entry).
 * - Max loss per trade: the risk % of the account's balance just before the trade, against the cap
 *   in force (the drawdown cut on realised equity, Q87).
 * - Max loss per day: each account's worst realised dip of the day, the trades' nets in close order
 *   from the balance at the day's start; the worst account counts. A partial close counts at the
 *   trade's close (fill-level realised P&L needs each fill's gross; Phase 5).
 * - Scored days: Mon–Fri from the start, today, and any weekend day with a trade or a journal entry.
 */
import { dateKeyIn, dayChecks, riskCapPct, toWallTime, type DayTrade, type ProgressRuleKey, type ProgressRuleSetting, type RiskSettings } from "@chartemis/core";
import { equityPath, reducedRiskAt, type EquityEvent } from "@/lib/grading/equity";
import type { ProgressCheckRow, ProgressDay, ProgressRuleRow, RuleId } from "@/lib/progress/view";

export interface JournalEntry {
  readonly day: string;
  readonly planFirstSavedAt: string | null;
  readonly closedAt: string | null;
}

export interface JournalTrade {
  readonly id: string;
  readonly accountId: string;
  readonly openedAt: string;
  readonly closedAt: string | null;
  readonly direction: "long" | "short";
  readonly entry: number;
  readonly stop: number | null;
  readonly net: number | null;
  readonly risk: number | null;
  readonly commission: number;
  readonly swap: number;
  readonly modelId: string | null;
  readonly discretionary: boolean;
  /** Imported and still waiting for its model (graded in 4C sets it). */
  readonly awaitingModel: boolean;
  /** The trade's R status (0018): "no-pip-value" has a stop but no risk in the account's currency yet. */
  readonly rStatus: "ok" | "no-stop" | "invalid-stop" | "no-pip-value" | "missed";
}

export interface JournalAccount {
  readonly id: string;
  readonly start: number;
  readonly events: readonly EquityEvent[];
}

export interface ProgressInput {
  readonly timeZone: string;
  /** "YYYY-MM-DD" in your zone. */
  readonly today: string;
  /** Now, as an instant. */
  readonly now: Date;
  /** First day scored. */
  readonly from: string;
  /** Your journal start (Q142): the first day you saved an entry; Journal by is "not recorded" before it. Null = today. */
  readonly journalStart: string | null;
  readonly rules: readonly ProgressRuleSetting[];
  readonly risk: Pick<RiskSettings, "maxRiskPct" | "discretionRiskPct" | "drawdown" | "dailyStopPct">;
  readonly entries: readonly JournalEntry[];
  readonly trades: readonly JournalTrade[];
  readonly accounts: readonly JournalAccount[];
}

/** The SQL rule keys as the screen names them. */
export const RULE_ID: Readonly<Record<ProgressRuleKey, RuleId>> = {
  "journal-by": "journal-by",
  "playbook-match": "playbook-match",
  "stop-loss-match": "stop-loss-match",
  "max-loss-per-trade": "max-loss-trade",
  "max-loss-per-day": "max-loss-day",
  "day-closed": "day-closed",
};

/** The six rules as the screen shows them, from your saved settings. */
export function ruleRows(rules: readonly (ProgressRuleSetting & { readonly rev?: number })[], dailyStopPct: number | null): ProgressRuleRow[] {
  const row = (key: ProgressRuleKey) => rules.find((r) => r.key === key);
  const meta: Record<ProgressRuleKey, Omit<ProgressRuleRow, "id" | "enabled" | "rev">> = {
    "journal-by": { stage: "prepare", title: `Journal by ${row("journal-by")?.limitTime ?? "07:00"}`, format: "time", condition: `Plan saved by ${row("journal-by")?.limitTime ?? "07:00"}, or late but before the first entry`, limit: row("journal-by")?.limitTime ?? "07:00", src: "Your rule" },
    "playbook-match": { stage: "trade", title: "Playbook match", format: "percent", condition: "Every trade has a model (not discretionary)", src: "Your rule" },
    "stop-loss-match": { stage: "trade", title: "Stop-loss match", format: "percent", condition: "Every trade has a stop on the loss side", src: "Your rule" },
    "max-loss-per-trade": { stage: "trade", title: "Max loss per trade", format: "risk", condition: "Risk within your cap, and loss ≤ planned risk + costs", src: "Your risk settings" },
    "max-loss-per-day": {
      stage: "trade",
      title: "Max loss per day",
      format: "percent",
      condition: dailyStopPct === null ? "Off: no daily stop in your risk settings" : `Realised loss within ${Math.abs(dailyStopPct)}% of the day's start`,
      src: "Your daily stop (Settings → Risk)",
    },
    "day-closed": { stage: "reflect", title: "Day closed", format: "closed", condition: "Day closed on Today → Close, the same day", src: "Your rule" },
  };
  return (["journal-by", "playbook-match", "stop-loss-match", "max-loss-per-trade", "max-loss-per-day", "day-closed"] as const).map((key) => ({
    id: RULE_ID[key],
    enabled: row(key)?.enabled ?? true,
    ...(row(key)?.rev === undefined ? {} : { rev: row(key)!.rev! }),
    ...meta[key],
  }));
}

const dayAfter = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const isWeekday = (day: string) => {
  const wd = new Date(`${day}T00:00:00Z`).getUTCDay();
  return wd >= 1 && wd <= 5;
};
const clock = (iso: string, tz: string) => toWallTime(new Date(iso), tz).slice(11, 19);

export function progressDays(input: ProgressInput): ProgressDay[] {
  const tz = input.timeZone;
  const dayOf = (iso: string) => dateKeyIn(new Date(iso), tz);
  const entryOf = new Map(input.entries.map((e) => [e.day, e]));
  const tradesOf = new Map<string, JournalTrade[]>();
  for (const t of input.trades) {
    const day = dayOf(t.openedAt);
    tradesOf.set(day, [...(tradesOf.get(day) ?? []), t]);
  }
  const accountOf = new Map(input.accounts.map((a) => [a.id, a]));
  const days: ProgressDay[] = [];
  for (let day = input.from; day <= input.today; day = dayAfter(day)) {
    const trades = tradesOf.get(day) ?? [];
    const entry = entryOf.get(day);
    const isToday = day === input.today;
    // Today is always scored (its rules show on Progress and Today), even on a weekend.
    if (!isToday && !isWeekday(day) && !trades.length && !entry) continue;
    const closed = !isToday || !!entry?.closedAt;
    const dayTrades: DayTrade[] = trades.map((t) => {
      const account = accountOf.get(t.accountId);
      const before = Date.parse(t.openedAt);
      const balance = account ? equityPath(account.start, account.events, before).at(-1)! : null;
      const reduced = account && input.risk.drawdown ? reducedRiskAt(account.start, account.events, before, input.risk.drawdown) : false;
      // Q60/Q115: a stop with no pip value yet, or no known balance, can't be checked: open, never 0%.
      const riskUnchecked = t.rStatus === "no-pip-value" || (t.risk !== null && !(balance !== null && balance > 0));
      return {
        openedAt: clock(t.openedAt, tz),
        model: t.modelId,
        discretionary: t.discretionary,
        awaitingModel: t.awaitingModel,
        direction: t.direction,
        entry: t.entry,
        stop: t.stop,
        net: t.net ?? 0,
        commission: t.commission,
        // Signed (Q122): a credit is negative and shrinks the allowance by what it added to net.
        swap: t.swap,
        risk: riskUnchecked ? null : t.risk,
        riskPct: riskUnchecked || t.risk === null ? null : (t.risk / balance!) * 100,
        riskUnchecked,
        capPct: riskCapPct({ discretion: t.discretionary, reducedRisk: reduced }, input.risk),
      };
    });
    // Each account's worst realised dip of the day, from its balance at the day's start; the worst counts.
    let worst: number | null = null;
    const closedToday = input.trades.filter((t) => t.closedAt && dayOf(t.closedAt) === day && t.net !== null);
    for (const account of input.accounts) {
      const own = closedToday.filter((t) => t.accountId === account.id).sort((a, b) => Date.parse(a.closedAt!) - Date.parse(b.closedAt!));
      if (!own.length) continue;
      const start = equityPath(account.start, account.events, Date.parse(own[0]!.closedAt!)).at(-1)!;
      let cum = 0;
      let low = 0;
      for (const t of own) {
        cum += t.net!;
        low = Math.min(low, cum);
      }
      const pct = start > 0 ? (low / start) * 100 : 0;
      worst = worst === null ? pct : Math.min(worst, pct);
    }
    const nowClock = toWallTime(input.now, tz).slice(11, 16);
    // D1: the plan's first save counts only on the day itself; one dated later (a backfill) is read as
    // after the limit and after every entry, never "on time" (0022 stamps only today's anyway).
    const firstSaved = entry?.planFirstSavedAt ? (dayOf(entry.planFirstSavedAt) === day ? clock(entry.planFirstSavedAt, tz) : "23:59:59") : null;
    const result = dayChecks({
      rules: input.rules,
      planFirstSavedAt: firstSaved,
      journalRecorded: day >= (input.journalStart ?? input.today),
      closed,
      // Day closed counts only when closed on the day itself; a later close never repairs it (as Q72's plan).
      journaled: !!entry?.closedAt && dayOf(entry.closedAt) === day,
      dayOver: !isToday,
      ...(closed ? {} : { now: nowClock }),
      trades: dayTrades,
      worstRealisedPct: worst,
      dailyStopPct: input.risk.dailyStopPct,
    });
    const n = dayTrades.length;
    const checks: ProgressCheckRow[] = (Object.entries(result.outcomes) as [ProgressRuleKey, NonNullable<(typeof result.outcomes)[ProgressRuleKey]>][]).map(([key, outcome]) => {
      const base = { date: day, rule: RULE_ID[key], outcome };
      if (key === "journal-by")
        return { ...base, value: entry?.planFirstSavedAt ? `${clock(entry.planFirstSavedAt, tz).slice(0, 5)}${result.journal?.late ? " · late" : ""}` : null, late: result.journal?.late ?? false, due: result.journal?.due ?? null };
      if (key === "day-closed") return { ...base, value: entry?.closedAt ? clock(entry.closedAt, tz).slice(0, 5) : null };
      if (key === "max-loss-per-day") return { ...base, value: null, ...(worst === null ? {} : { pctOfBalance: worst }) };
      if (key === "playbook-match") return { ...base, value: n ? `${dayTrades.filter((t) => t.model && !t.discretionary).length} of ${n}` : null };
      if (key === "stop-loss-match") return { ...base, value: n ? `${trades.filter((t) => t.rStatus === "ok" || t.rStatus === "no-pip-value").length} of ${n}` : null };
      return { ...base, value: n ? `${n} ${n === 1 ? "trade" : "trades"}` : null };
    });
    days.push({
      date: day,
      label: new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }),
      checks,
      score: result.score,
      isToday,
      weekday: isWeekday(day),
      journaled: !!entry?.closedAt && dayOf(entry.closedAt) === day,
      traded: trades.length > 0,
    });
  }
  return days;
}

/**
 * Today's Journal by check alone (D10), by the same rules as Progress: it needs only the day's entry,
 * your journal start and when today's trades opened, so Today never waits for the 13-week history.
 * Null when the rule is off.
 */
export function todayJournalBy(
  input: Pick<ProgressInput, "timeZone" | "today" | "now" | "journalStart" | "rules" | "risk"> & { readonly entry: JournalEntry | null; readonly openedAt: readonly string[] },
): ProgressCheckRow | null {
  const { entry, openedAt, ...rest } = input;
  const [day] = progressDays({
    ...rest,
    rules: rest.rules.map((r) => (r.key === "journal-by" ? r : { ...r, enabled: false })),
    from: rest.today,
    entries: entry ? [entry] : [],
    // Only the opening times matter to this check: every other rule is off here and its figures are placeholders.
    trades: openedAt.map((at, i) => ({
      id: String(i), accountId: "", openedAt: at, closedAt: null, direction: "long", entry: 1, stop: null, net: null, risk: null,
      commission: 0, swap: 0, modelId: null, discretionary: false, awaitingModel: false, rStatus: "no-stop",
    })),
    accounts: [],
  });
  return day?.checks.find((c) => c.rule === "journal-by") ?? null;
}
