import "server-only";
import { dateKeyIn, PROGRESS_RULE_KEYS, zonedWallTimeToUtc, type ProgressRuleKey, type ProgressRuleSetting, type TradingSettings } from "@chartemis/core";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { requireUser } from "@/lib/auth/user";
import type { EquityEvent } from "@/lib/grading/equity";
import { closedShare, heatMapFrom, progressHeatMap, progressSummary, ruleSummaries, type ProgressCheckRow, type ProgressView, type RuleId, type RuleSummary } from "@/lib/progress/view";
import { readTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { MAX_LEDGER, readAll } from "@/lib/trades/ledger";
import { progressDays, ruleRows, todayJournalBy, type JournalTrade } from "./progress-days";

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
  /** One line for tomorrow, written on Close (0033; audit P1-3). */
  readonly tomorrow: string | null;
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
  /** Today's trades, oldest first: for Close's "Your trades". */
  readonly rows: readonly { readonly id: string; readonly symbol: string; readonly direction: "long" | "short"; readonly openedAt: string; readonly r: number | null; readonly graded: boolean; readonly toGrade: boolean }[];
}

export type JournalData =
  | { readonly settings: null }
  | {
      readonly settings: TradingSettings;
      readonly today: string;
      readonly now: string;
      readonly entry: JournalDay;
      readonly summary: TodaySummary;
      readonly carried: CarriedLine | null;
      /** Null when the history couldn't be read (the plan and close still work). */
      readonly progress: ProgressView | null;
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


type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * The accounts Today and Progress read: active, and not backtest (Q145, Ikram 27 Nov: a backtest
 * session's many trades must not break the daily caps or the daily stop). The caller has checked the user.
 */
/** Today's and Progress's accounts (Q145), also the Notebook's day summary (Q152): active, not backtest. */
export async function journalAccounts() {
  const [accounts, types] = await Promise.all([loadAccounts(), loadAccountTypes()]);
  const backtest = backtestTypeIds(types);
  return accounts.filter((a) => a.status === "active" && !backtest.has(a.typeId));
}

const toEntry = (row: { day: string; plan: string | null; plan_first_saved_at: string | null; plan_saved_at: string | null; mood: number | null; sleep: number | null; confidence: number | null; note: string | null; closed_at: string | null; tomorrow: string | null; rev: number } | null | undefined, today: string): JournalDay =>
  row
    ? { day: row.day, plan: row.plan, planFirstSavedAt: row.plan_first_saved_at, planSavedAt: row.plan_saved_at, mood: row.mood, sleep: row.sleep, confidence: row.confidence, note: row.note, closedAt: row.closed_at, tomorrow: row.tomorrow, rev: row.rev }
    : { day: today, plan: null, planFirstSavedAt: null, planSavedAt: null, mood: null, sleep: null, confidence: null, note: null, closedAt: null, tomorrow: null, rev: 0 };

/**
 * Today's trades on your active accounts: how many, their net R, and how many the grading queue
 * would still offer (closed, with net and lots, not waiting for a pip value, not graded): the same
 * filters as `/grade` and the Dashboard count, so every "to grade" agrees.
 */
async function todaySummary(supabase: Client, accountIds: readonly string[], dayStart: string, now: Date): Promise<TodaySummary> {
  if (!accountIds.length) return { trades: 0, ungraded: 0, netR: null, withR: 0, rows: [] };
  const rows = must(
    await readAll((f, t) =>
      supabase
        .from("trades")
        .select("id, symbol, direction, opened_at, closed_at, net, lots, r, r_status")
        .in("account_id", [...accountIds])
        .is("archived_at", null)
        .eq("trade_type", "live")
        .gte("opened_at", dayStart)
        .lte("opened_at", now.toISOString())
        .order("opened_at")
        .order("id")
        .range(f, t),
    ),
  );
  const offered = rows.filter((t) => t.closed_at && t.net !== null && t.lots !== null && t.r_status !== "no-pip-value").map((t) => t.id);
  const graded = new Set<string>();
  for (let i = 0; i < offered.length; i += 100) {
    const r = await supabase.from("trade_reviews").select("trade_id").in("trade_id", offered.slice(i, i + 100));
    if (r.error || !r.data) throw new Error("Could not read your grades");
    for (const x of r.data) graded.add(x.trade_id);
  }
  const withR = rows.filter((t) => t.r !== null);
  return {
    trades: rows.length,
    ungraded: offered.filter((id) => !graded.has(id)).length,
    netR: withR.length ? withR.reduce((a, t) => a + t.r!, 0) : null,
    withR: withR.length,
    rows: rows.map((t) => ({
      id: t.id,
      symbol: t.symbol,
      direction: t.direction === "short" ? ("short" as const) : ("long" as const),
      openedAt: t.opened_at,
      r: t.r,
      graded: graded.has(t.id),
      toGrade: offered.includes(t.id) && !graded.has(t.id),
    })),
  };
}

/** The last journal day before today and its line for tomorrow, shown on today's Prepare (audit P1-3). */
export interface CarriedLine {
  readonly day: string;
  readonly text: string;
}

export type DayStatus =
  | { readonly settings: null }
  | { readonly settings: TradingSettings; readonly today: string; readonly entry: JournalDay; readonly summary: TodaySummary; readonly carried: CarriedLine | null };

/** Today's entry and trades only: the light read (no history, no write). The path only names where a sign-in returns to. */
export async function loadDayStatus(pathname: string): Promise<DayStatus> {
  await requireUser(pathname);
  return readDayStatus();
}

/** One read per request, shared by the page, its title and the shell (D10). */
const readDayStatus = cache(async (): Promise<DayStatus> => {
  const saved = await readTradingSettings();
  if (!saved.settings) return { settings: null };
  const tz = saved.settings.timeZone;
  const now = new Date();
  const today = dateKeyIn(now, tz);
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const dayStart = zonedWallTimeToUtc(y, m, d, 0, 0, tz).toISOString();
  const supabase = await createClient();
  const accounts = await journalAccounts();
  const [entry, summary, last] = await Promise.all([
    supabase.from("daily_entries").select("*").eq("day", today).maybeSingle(),
    todaySummary(supabase, accounts.map((a) => a.id), dayStart, now),
    // The last journal day in the week before today: its line for tomorrow carries over (a Friday's to Monday).
    supabase.from("daily_entries").select("day, tomorrow").lt("day", today).gte("day", minusDays(today, 7)).order("day", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (entry.error || last.error) throw new Error("Could not read your journal");
  const carried = last.data?.tomorrow ? { day: last.data.day, text: last.data.tomorrow } : null;
  return { settings: saved.settings, today, entry: toEntry(entry.data, today), summary, carried };
});

/**
 * Progress on your own data (4D-i): the day journal, the five Progress rules (added on
 * first use, Q14 pattern, after the sign-in check) and the last 13 weeks scored on read (Ikram,
 * 27 Nov: results are never stored). Across all your accounts: the journal is one per day.
 * Without saved settings there is no time zone, so nothing is read ("set your zone first").
 */
export async function loadJournal(pathname: string): Promise<JournalData> {
  await requireUser(pathname);
  return readJournal();
}

/** Your Progress rules, one read per request. The caller has checked the user. */
const readProgressRules = cache(async (): Promise<readonly (ProgressRuleSetting & { readonly rev: number })[]> => {
  const supabase = await createClient();
  // The six rules are added on first use only (Q14 pattern): a read, and the write only when one is missing.
  let ruleRowsDb = await supabase.from("progress_rules").select("key, enabled, limit_time, rev").order("key");
  if (!ruleRowsDb.error && (ruleRowsDb.data?.length ?? 0) < PROGRESS_RULE_KEYS.length) {
    const seeded = await supabase.rpc("ensure_progress_rules");
    if (seeded.error) throw new Error("Could not set up your Progress rules");
    ruleRowsDb = await supabase.from("progress_rules").select("key, enabled, limit_time, rev").order("key");
  }
  if (ruleRowsDb.error || !ruleRowsDb.data) throw new Error("Could not read your Progress rules");
  return ruleRowsDb.data
    .filter((r): r is typeof r & { key: ProgressRuleKey } => (PROGRESS_RULE_KEYS as readonly string[]).includes(r.key))
    .map((r) => ({ key: r.key, enabled: r.enabled, limitTime: r.limit_time, rev: r.rev }));
});

/** Q142: your journal start is the first day you saved an entry (before it, Journal by is "not recorded"). */
const readJournalStart = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const first = await supabase.from("daily_entries").select("day").order("day").limit(1).maybeSingle();
  if (first.error) throw new Error("Could not read your journal");
  return first.data?.day ?? null;
});

export type TodayData =
  | { readonly settings: null }
  | (Extract<DayStatus, { settings: TradingSettings }> & {
      readonly now: string;
      /** Today's Journal by check; null when it is off or couldn't be read (the plan and close still work). */
      readonly journalBy: ProgressCheckRow | null;
    });

/**
 * Today's own read (D10): the day, and its Journal by check worked out by the same code as Progress
 * for today alone, so the page never waits for the 13-week history.
 */
export async function loadToday(pathname: string): Promise<TodayData> {
  const day = await loadDayStatus(pathname);
  if (!day.settings) return { settings: null };
  const now = new Date();
  let journalBy: ProgressCheckRow | null = null;
  try {
    const [rules, journalStart] = await Promise.all([readProgressRules(), readJournalStart()]);
    journalBy = todayJournalBy({
      timeZone: day.settings.timeZone,
      today: day.today,
      now,
      journalStart,
      rules,
      risk: day.settings.risk,
      entry: day.entry.rev ? day.entry : null,
      openedAt: day.summary.rows.map((t) => t.openedAt),
    });
  } catch (e) {
    unstable_rethrow(e);
  }
  return { ...day, now: now.toISOString(), journalBy };
}

const readJournal = cache(async (): Promise<JournalData> => {
  const day = await readDayStatus();
  if (!day.settings) return { settings: null };
  const settings = day.settings;
  const supabase = await createClient();
  const rules = await readProgressRules();
  let progress: ProgressView | null = null;
  try {
    progress = await progressView(supabase, settings, day.today, rules);
  } catch (e) {
    unstable_rethrow(e);
    // A history too long to read, or a failed read: Progress says so; the plan and close still work.
    progress = null;
  }
  return { settings, today: day.today, now: new Date().toISOString(), entry: day.entry, summary: day.summary, carried: day.carried, progress, rules };
});

/** The last 13 weeks scored on read, with each rule's average. Throws on a failed or oversized read. */
async function progressView(supabase: Client, settings: TradingSettings, today: string, rules: readonly ProgressRuleSetting[]): Promise<ProgressView> {
  const tz = settings.timeZone;
  const now = new Date();
  const from = minusDays(today, DAYS_SCORED - 1);
  // A day's trades are read from the day before `from` (UTC), so a zone ahead of UTC loses none.
  const fromInstant = `${minusDays(from, 1)}T00:00:00Z`;
  // D8, Q145: the same accounts as today's count: active and not backtest.
  const accounts = await journalAccounts();
  const accountIds = accounts.map((a) => a.id);
  const journalStart = await readJournalStart();
  const [entries, trades, closed, txs] = await Promise.all([
    readAll((f, t) => supabase.from("daily_entries").select("day, plan_first_saved_at, closed_at").gte("day", from).order("day").range(f, t)).then(must),
    accountIds.length
      ? readAll((f, t) =>
          supabase
            .from("trades")
            .select("id, account_id, opened_at, closed_at, direction, entry, stop, net, r, risk, commission, swap, model_id, discretionary, source, r_status")
            .in("account_id", accountIds)
            .is("archived_at", null)
            .eq("trade_type", "live")
            .gte("opened_at", fromInstant)
            .order("opened_at")
            .order("id")
            .range(f, t),
        ).then(must)
      : Promise.resolve([]),
    // Every closed live trade (up to now), for each account's balance at any moment (the ledger's rules).
    accountIds.length
      ? readAll((f, t) =>
          supabase.from("trades").select("id, account_id, closed_at, net").in("account_id", accountIds).is("archived_at", null).eq("trade_type", "live").not("closed_at", "is", null).lte("closed_at", now.toISOString()).order("id").range(f, t),
          MAX_LEDGER,
        ).then(must)
      : Promise.resolve([]),
    accountIds.length ? readAll((f, t) => supabase.from("prop_transactions").select("id, account_id, kind, amount, occurred_on").in("account_id", accountIds).order("id").range(f, t)).then(must) : Promise.resolve([]),
  ]);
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
    rStatus: (["ok", "no-stop", "invalid-stop", "no-pip-value", "missed"] as const).find((x) => x === t.r_status) ?? "no-stop",
  }));
  const events = new Map<string, EquityEvent[]>();
  // Added in place: a new list per trade would copy a long history once for every trade in it.
  const push = (id: string, e: EquityEvent) => {
    const list = events.get(id);
    if (list) list.push(e);
    else events.set(id, [e]);
  };
  for (const t of closed) if (t.closed_at && t.net !== null) push(t.account_id, { at: Date.parse(t.closed_at), kind: "trade", amount: t.net });
  // D6: a transaction counts at the start of its date in your zone, as the ledger.
  const midnight = (day: string) => {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    return zonedWallTimeToUtc(y, m, d, 0, 0, tz).getTime();
  };
  for (const x of txs) push(x.account_id, { at: midnight(x.occurred_on), kind: x.kind === "payout" || x.kind === "reset" ? x.kind : "fee", amount: x.amount });

  const days = progressDays({
    timeZone: tz,
    today,
    now,
    from,
    journalStart,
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
  // D9: the averages read the scored days' trades only; a trade still waiting for its model isn't counted for Playbook match.
  const scored = new Set(days.map((d) => d.date));
  const inPeriod = journalTrades.filter((t) => scored.has(dateKeyIn(new Date(t.openedAt), tz)));
  const decidedModel = inPeriod.filter((t) => !t.awaitingModel);
  const share = (ok: number, n: number) => (n ? `${Math.round((ok / n) * 100)}% of ${n} ${n === 1 ? "trade" : "trades"}` : "No trades");
  const losses = inPeriod.filter((t) => t.net !== null && t.risk !== null && t.net < 0);
  const lossR = trades.filter((t) => t.r !== null && t.r < 0 && inPeriod.some((x) => x.id === t.id)).map((t) => t.r!);
  const dips = days.flatMap((d) => d.checks.filter((c) => c.rule === "max-loss-day" && c.pctOfBalance !== undefined).map((c) => c.pctOfBalance!));
  const averages: Record<RuleId, RuleSummary["average"]> = {
    "journal-by": { kind: "text", text: avgTime },
    "playbook-match": { kind: "text", text: share(decidedModel.filter((t) => t.modelId && !t.discretionary).length, decidedModel.length) },
    "stop-loss-match": { kind: "text", text: share(inPeriod.filter((t) => t.rStatus === "ok" || t.rStatus === "no-pip-value").length, inPeriod.length) },
    "max-loss-trade": lossR.length
      ? { kind: "text", text: `avg loss ${(lossR.reduce((a, b) => a + b, 0) / lossR.length).toFixed(2).replace("-", "−")}R (${lossR.length} ${lossR.length === 1 ? "trade" : "trades"})` }
      : { kind: "text", text: losses.length ? "No losses with R" : "No losses" },
    "max-loss-day": dips.length ? { kind: "pct-of-balance", pct: dips.reduce((a, b) => a + b, 0) / dips.length, suffix: `avg worst dip over ${dips.length} ${dips.length === 1 ? "day" : "days"}` } : { kind: "text", text: "No trading days yet" },
    "day-closed": closedShare(days),
  };

  return {
    rules: rows,
    days,
    today: todayDay,
    summaries: ruleSummaries(rows, days, todayDay, averages),
    summary: progressSummary(days),
    heatMap: progressHeatMap(days, heatMapFrom(from, journalStart, today), today, from, "before the last 13 weeks"),
    periodLabel: "last 13 weeks",
    editHref: "/progress/edit",
    footnote: "",
  };
}

/**
 * The top bar's discipline streak (UI upgrade PR 2): the Progress view's, or null (signed out, no
 * settings, or a failed read). Never throws or redirects: the page itself checks the user.
 */
export const loadShellStreak = cache(async (): Promise<{ current: number; best: number; mark: number | null; href: string } | null> => {
  try {
    const journal = await loadJournal("/progress");
    if (!journal.settings || !journal.progress) return null;
    const { current, best, mark } = journal.progress.summary.streak;
    return { current, best, mark, href: "/progress" };
  } catch (e) {
    // Signed out: the page itself redirects, so the streak just stays hidden. Next's other signals go through.
    const digest = e && typeof e === "object" && "digest" in e ? String((e as { digest: unknown }).digest) : "";
    if (!digest.startsWith("NEXT_REDIRECT")) unstable_rethrow(e);
    return null;
  }
});
