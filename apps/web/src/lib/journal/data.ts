import "server-only";
import { dateKeyIn, PROGRESS_RULE_KEYS, type ProgressRuleKey, type ProgressRuleSetting, type TradingSettings } from "@chartemis/core";
import { cache } from "react";
import { loadAccounts } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";
import type { EquityEvent } from "@/lib/grading/equity";
import { progressHeatMap, progressSummary, ruleSummaries, type ProgressView, type RuleId, type RuleSummary } from "@/lib/progress/view";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { readAll } from "@/lib/trades/ledger";
import { progressDays, ruleRows, type JournalTrade } from "./progress-days";

/** Days scored on Progress: the last 13 weeks, today included. */
export const DAYS_SCORED = 91;

export interface JournalDay {
  readonly day: string;
  readonly plan: string | null;
  readonly planFirstSavedAt: string | null;
  readonly planSavedAt: string | null;
  readonly mood: number | null;
  readonly sleep: number | null;
  readonly confidence: number | null;
  readonly note: string | null;
  readonly closedAt: string | null;
  /** 0 for a day not saved yet. */
  readonly rev: number;
}

export interface TodaySummary {
  /** Live trades opened today. */
  readonly trades: number;
  /** Closed live trades from today still to grade. */
  readonly ungraded: number;
  /** Net R over today's trades with an R; null with none. */
  readonly netR: number | null;
  readonly withR: number;
}

export type JournalData =
  | { readonly settings: null }
  | {
      readonly settings: TradingSettings;
      readonly today: string;
      readonly now: string;
      readonly entry: JournalDay;
      readonly summary: TodaySummary;
      readonly progress: ProgressView;
      readonly rules: readonly (ProgressRuleSetting & { readonly rev: number })[];
    };

const minusDays = (day: string, n: number) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

const must = <T,>(rows: T[] | null): T[] => {
  if (!rows) throw new Error("Could not read your journal");
  return rows;
};

/**
 * Today and Progress on your own data (4D-i): the day journal, the five Progress rules (added on
 * first use, Q14 pattern, after the sign-in check) and the last 13 weeks scored on read (Ikram,
 * 27 Nov: results are never stored). Across all your accounts: the journal is one per day.
 * Without saved settings there is no time zone, so nothing is read ("set your zone first").
 */
export const loadJournal = cache(async (pathname: string): Promise<JournalData> => {
  await requireUser(pathname);
  const saved = await loadTradingSettings(pathname);
  if (!saved.settings) return { settings: null };
  const settings = saved.settings;
  const tz = settings.timeZone;
  const now = new Date();
  const today = dateKeyIn(now, tz);
  const from = minusDays(today, DAYS_SCORED - 1);
  // A day's trades are read from the day before `from` (UTC), so a zone ahead of UTC loses none.
  const fromInstant = `${minusDays(from, 1)}T00:00:00Z`;
  const supabase = await createClient();
  const seeded = await supabase.rpc("ensure_progress_rules");
  if (seeded.error) throw new Error("Could not set up your Progress rules");

  const accounts = await loadAccounts();
  const accountIds = accounts.map((a) => a.id);
  const [entries, ruleRowsDb, trades, closed, txs] = await Promise.all([
    readAll((f, t) => supabase.from("daily_entries").select("*").gte("day", from).order("day").range(f, t)).then(must),
    supabase.from("progress_rules").select("key, enabled, limit_time, rev").order("key"),
    accountIds.length
      ? readAll((f, t) =>
          supabase
            .from("trades")
            .select("id, account_id, opened_at, closed_at, direction, entry, stop, net, r, risk, commission, swap, model_id, discretionary, source")
            .in("account_id", accountIds)
            .is("archived_at", null)
            .eq("trade_type", "live")
            .gte("opened_at", fromInstant)
            .order("opened_at")
            .order("id")
            .range(f, t),
        ).then(must)
      : Promise.resolve([]),
    // Every closed live trade, for each account's balance at any moment (the ledger's rules).
    accountIds.length
      ? readAll((f, t) => supabase.from("trades").select("id, account_id, closed_at, net").in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).order("id").range(f, t)).then(must)
      : Promise.resolve([]),
    accountIds.length ? readAll((f, t) => supabase.from("prop_transactions").select("id, account_id, kind, amount, occurred_on").in("account_id", accountIds).order("id").range(f, t)).then(must) : Promise.resolve([]),
  ]);
  if (ruleRowsDb.error || !ruleRowsDb.data) throw new Error("Could not read your Progress rules");
  const rules = ruleRowsDb.data
    .filter((r): r is typeof r & { key: ProgressRuleKey } => (PROGRESS_RULE_KEYS as readonly string[]).includes(r.key))
    .map((r) => ({ key: r.key, enabled: r.enabled, limitTime: r.limit_time, rev: r.rev }));

  const journalTrades: JournalTrade[] = trades.map((t) => ({
    id: t.id,
    accountId: t.account_id,
    openedAt: t.opened_at,
    closedAt: t.closed_at,
    direction: t.direction === "short" ? "short" : "long",
    entry: t.entry,
    stop: t.stop,
    net: t.net,
    risk: t.risk,
    commission: t.commission,
    swap: t.swap,
    modelId: t.model_id,
    discretionary: t.discretionary,
    // An import waits for its model until it is graded (0019); a typed trade always has one or the flag.
    awaitingModel: t.model_id === null && !t.discretionary && t.source === "ctrader",
  }));
  const events = new Map<string, EquityEvent[]>();
  const push = (id: string, e: EquityEvent) => events.set(id, [...(events.get(id) ?? []), e]);
  for (const t of closed) if (t.closed_at && t.net !== null) push(t.account_id, { at: Date.parse(t.closed_at), kind: "trade", amount: t.net });
  for (const x of txs) push(x.account_id, { at: Date.parse(`${x.occurred_on}T00:00:00Z`), kind: x.kind === "payout" || x.kind === "reset" ? x.kind : "fee", amount: x.amount });

  const days = progressDays({
    timeZone: tz,
    today,
    now,
    from,
    rules,
    risk: settings.risk,
    entries: entries.map((e) => ({ day: e.day, planFirstSavedAt: e.plan_first_saved_at, closedAt: e.closed_at })),
    trades: journalTrades,
    accounts: accounts.map((a) => ({ id: a.id, start: a.baseBalance, events: events.get(a.id) ?? [] })),
  });
  const todayDay = days.find((d) => d.isToday)!;
  const rows = ruleRows(rules, settings.risk.dailyStopPct);

  // Each rule's "average" over the period, from the same rows.
  const planTimes = days.flatMap((d) => d.checks.filter((c) => c.rule === "journal-by" && c.value).map((c) => c.value!.slice(0, 5)));
  const avgTime = (() => {
    if (!planTimes.length) return "No plans saved yet";
    const m = Math.round(planTimes.map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))).reduce((a, b) => a + b, 0) / planTimes.length);
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")} (${planTimes.length} ${planTimes.length === 1 ? "day" : "days"})`;
  })();
  const share = (ok: number, n: number) => (n ? `${Math.round((ok / n) * 100)}% of ${n} ${n === 1 ? "trade" : "trades"}` : "No trades");
  const losses = journalTrades.filter((t) => t.net !== null && t.risk !== null && t.net < 0);
  const lossR = trades.filter((t) => t.r !== null && t.r < 0).map((t) => t.r!);
  const dips = days.flatMap((d) => d.checks.filter((c) => c.rule === "max-loss-day" && c.pctOfBalance !== undefined).map((c) => c.pctOfBalance!));
  const averages: Record<RuleId, RuleSummary["average"]> = {
    "journal-by": { kind: "text", text: avgTime },
    "playbook-match": { kind: "text", text: share(journalTrades.filter((t) => t.modelId && !t.discretionary).length, journalTrades.length) },
    "stop-loss-match": { kind: "text", text: share(journalTrades.filter((t) => t.risk !== null).length, journalTrades.length) },
    "max-loss-trade": lossR.length
      ? { kind: "text", text: `avg loss ${(lossR.reduce((a, b) => a + b, 0) / lossR.length).toFixed(2).replace("-", "−")}R (${lossR.length} ${lossR.length === 1 ? "trade" : "trades"})` }
      : { kind: "text", text: losses.length ? "No losses with R" : "No losses" },
    "max-loss-day": dips.length ? { kind: "pct-of-balance", pct: dips.reduce((a, b) => a + b, 0) / dips.length, suffix: `avg worst dip over ${dips.length} ${dips.length === 1 ? "day" : "days"}` } : { kind: "text", text: "No trading days yet" },
  };

  const entryRow = entries.find((e) => e.day === today);
  const todays = journalTrades.filter((t) => dateKeyIn(new Date(t.openedAt), tz) === today);
  const closedToday = todays.filter((t) => t.closedAt);
  const graded = closedToday.length
    ? await supabase.from("trade_reviews").select("trade_id").in("trade_id", closedToday.map((t) => t.id))
    : { data: [] as { trade_id: string }[], error: null };
  if (graded.error) throw new Error("Could not read your grades");
  const withR = trades.filter((t) => todays.some((x) => x.id === t.id) && t.r !== null);

  return {
    settings,
    today,
    now: now.toISOString(),
    entry: entryRow
      ? {
          day: entryRow.day,
          plan: entryRow.plan,
          planFirstSavedAt: entryRow.plan_first_saved_at,
          planSavedAt: entryRow.plan_saved_at,
          mood: entryRow.mood,
          sleep: entryRow.sleep,
          confidence: entryRow.confidence,
          note: entryRow.note,
          closedAt: entryRow.closed_at,
          rev: entryRow.rev,
        }
      : { day: today, plan: null, planFirstSavedAt: null, planSavedAt: null, mood: null, sleep: null, confidence: null, note: null, closedAt: null, rev: 0 },
    summary: {
      trades: todays.length,
      ungraded: closedToday.length - (graded.data?.length ?? 0),
      netR: withR.length ? withR.reduce((a, t) => a + t.r!, 0) : null,
      withR: withR.length,
    },
    progress: {
      rules: rows,
      days,
      today: todayDay,
      summaries: ruleSummaries(rows, days, todayDay, averages),
      summary: progressSummary(days),
      heatMap: progressHeatMap(days, from, today, from, "before the last 13 weeks"),
      periodLabel: "last 13 weeks",
      editHref: "/progress/edit",
      footnote: "",
    },
    rules,
  };
});
