import { parseWallTime, PROGRESS_RULE_KEYS, TZ_UK } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { FIXTURE_TRADES } from "@/lab/fixtures";
import { DAILY_ENTRIES } from "@/lab/notebook-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";
import { progressSummary } from "@/lib/progress/view";
import { progressDays, ruleRows, todayJournalBy, type JournalTrade, type ProgressInput } from "./progress-days";

const RULES = PROGRESS_RULE_KEYS.map((key) => ({ key, enabled: true, limitTime: key === "journal-by" ? "07:00" : null }));
const RISK = { maxRiskPct: 1, discretionRiskPct: 0.5, drawdown: null, dailyStopPct: -2 };
const trade = (over: Partial<JournalTrade>): JournalTrade => ({
  id: "t1",
  accountId: "a",
  openedAt: "2026-11-19T08:42:00Z",
  closedAt: "2026-11-19T09:57:00Z",
  direction: "short",
  entry: 1.08425,
  stop: 1.08525,
  net: 1950,
  risk: 1000,
  commission: 50,
  swap: 0,
  modelId: "m",
  discretionary: false,
  awaitingModel: false,
  rStatus: "ok",
  ...over,
});
// Thursday 19 Nov 2026 at 10:48 UK (November: UTC).
const BASE: ProgressInput = {
  timeZone: "Europe/London",
  today: "2026-11-19",
  now: new Date("2026-11-19T10:48:00Z"),
  from: "2026-11-16",
  journalStart: "2026-11-16",
  rules: RULES,
  risk: RISK,
  entries: [{ day: "2026-11-19", planFirstSavedAt: "2026-11-19T07:12:00Z", closedAt: null }],
  trades: [trade({})],
  accounts: [{ id: "a", start: 100_000, events: [] }],
};

describe("progressDays (4D-i: your Progress, worked out on read)", () => {
  it("Mon–Thu scored; today (19 Nov) is 4 met of 4 decided, 2 open (Day closed too); the plan met, late (Q72)", () => {
    const days = progressDays(BASE);
    expect(days.map((d) => d.date)).toEqual(["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19"]);
    const today = days.at(-1)!;
    expect(today).toMatchObject({ isToday: true, score: { met: 4, decided: 4, open: 2 } });
    expect(today.checks.find((c) => c.rule === "day-closed")?.outcome).toBe("open");
    expect(today.checks.find((c) => c.rule === "journal-by")).toMatchObject({ outcome: "met", late: true, value: "07:12 · late" });
    expect(today.checks.find((c) => c.rule === "max-loss-day")?.outcome).toBe("open");
  });

  it("a past day with no plan and no trade: every rule not applicable, nothing decided", () => {
    const mon = progressDays(BASE)[0]!;
    expect(mon.score).toMatchObject({ decided: 0, open: 0, perfect: null });
  });

  it("Max loss per day on the account's balance at the day's start: −2.00% met, −2.01% missed (Q64)", () => {
    const at = (net: number) =>
      progressDays({ ...BASE, today: "2026-11-20", now: new Date("2026-11-20T12:00:00Z"), entries: [], trades: [trade({ net, risk: 3000 })] })
        .find((d) => d.date === "2026-11-19")!
        .checks.find((c) => c.rule === "max-loss-day")!;
    expect(at(-2000)).toMatchObject({ outcome: "met", pctOfBalance: -2 });
    expect(at(-2010).outcome).toBe("missed");
  });

  it("Max loss per trade: risk % of the balance just before the trade, against the cap (1%)", () => {
    const later = (risk: number) =>
      progressDays({
        ...BASE,
        today: "2026-11-20",
        now: new Date("2026-11-20T12:00:00Z"),
        trades: [trade({ id: "t0", openedAt: "2026-11-18T08:00:00Z", closedAt: "2026-11-18T09:00:00Z", net: 10_000 }), trade({ risk, net: -risk })],
        // The account's events carry its closed trades (the server builds them from the same rows).
        accounts: [{ id: "a", start: 100_000, events: [{ at: Date.parse("2026-11-18T09:00:00Z"), kind: "trade", amount: 10_000 }] }],
      })
        .find((d) => d.date === "2026-11-19")!
        .checks.find((c) => c.rule === "max-loss-trade")!.outcome;
    // The balance before 19 Nov is 110,000: 1,100 is exactly 1%, 1,200 is over.
    expect(later(1100)).toBe("met");
    expect(later(1200)).toBe("missed");
  });

  it("an imported trade waiting for its model keeps Playbook match open; a weekend day with a trade is scored", () => {
    const days = progressDays({ ...BASE, today: "2026-11-22", now: new Date("2026-11-22T12:00:00Z"), trades: [trade({ openedAt: "2026-11-21T10:00:00Z", closedAt: "2026-11-21T11:00:00Z", modelId: null, awaitingModel: true })] });
    const sat = days.find((d) => d.date === "2026-11-21")!;
    expect(sat.weekday).toBe(false);
    expect(sat.checks.find((c) => c.rule === "playbook-match")?.outcome).toBe("open");
    expect(days.some((d) => d.date === "2026-11-22")).toBe(true); // today is always scored
  });

  it("Q142: before your journal start a trade day's Journal by is not recorded, not missed", () => {
    const at = (start: string | null) =>
      progressDays({ ...BASE, today: "2026-11-20", now: new Date("2026-11-20T12:00:00Z"), entries: [], journalStart: start }).find((d) => d.date === "2026-11-19")!.checks.find((c) => c.rule === "journal-by")!.outcome;
    expect(at(null)).toBe("not-recorded");
    expect(at("2026-11-20")).toBe("not-recorded");
    expect(at("2026-11-17")).toBe("missed");
  });

  it("a rule turned off is not scored; the rows say so", () => {
    const off = RULES.map((r) => (r.key === "playbook-match" ? { ...r, enabled: false } : r));
    expect(progressDays({ ...BASE, rules: off }).at(-1)!.checks.some((c) => c.rule === "playbook-match")).toBe(false);
    expect(ruleRows(off, -2).find((r) => r.id === "playbook-match")?.enabled).toBe(false);
    expect(ruleRows(off, -2).find((r) => r.id === "max-loss-day")?.condition).toBe("Realised loss within 2% of the day's start");
    expect(ruleRows(off, null).find((r) => r.id === "max-loss-day")?.condition).toMatch(/^Off/);
  });
});

describe("the fixture month through the live path (rules-auditor D11)", () => {
  const at = (wall: string) => {
    const p = parseWallTime(wall.length === 16 ? `${wall}:00` : wall, TZ_UK);
    if (!p.ok) throw new Error(wall);
    return p.at.toISOString();
  };
  const trades: JournalTrade[] = FIXTURE_TRADES.map((t, i) => ({
    id: `t${i}`,
    accountId: "ftmo",
    openedAt: at(t.openedAt),
    closedAt: at(`${t.openedAt.slice(0, 10)}T${t.closedAt}`),
    direction: t.direction === "Long" ? "long" : "short",
    entry: t.entry,
    stop: t.stop,
    net: t.net,
    risk: t.risk,
    commission: t.commission,
    swap: 0,
    modelId: t.model,
    discretionary: false,
    awaitingModel: false,
    rStatus: "ok",
  }));
  // Journal by is left off: the fixtures record no plan times before 19 Nov ("not recorded" in the lab).
  const rules = PROGRESS_RULE_KEYS.map((key) => ({ key, enabled: key !== "journal-by", limitTime: key === "journal-by" ? "07:00" : null }));
  const input = {
    timeZone: "Europe/London",
    today: "2026-11-19",
    now: new Date("2026-11-19T10:48:00Z"),
    from: "2026-11-02",
    journalStart: null,
    rules,
    risk: LAB_SETTINGS.risk,
    // The lab journal: 2–18 Nov closed (13 days), 19 Nov still open.
    entries: DAILY_ENTRIES.map((e) => ({ day: e.date, planFirstSavedAt: null, closedAt: e.finishedAt === null ? null : at(`${e.date}T18:00`) })),
    trades,
    accounts: [{ id: "ftmo", start: 100_000, events: trades.filter((t) => Date.parse(t.closedAt!) <= Date.parse("2026-11-19T10:48:00Z")).map((t) => ({ at: Date.parse(t.closedAt!), kind: "trade" as const, amount: t.net! })) }],
  };
  const days = progressDays(input);

  it("13 perfect days (11 trading days and the journaled 4 and 10 Nov), a discipline streak of 13, and today (19 Nov) open: fixtures.md's Progress figures", () => {
    expect(days.filter((d) => d.score.perfect === true)).toHaveLength(13);
    expect(progressSummary(days).streak).toEqual({ current: 13, best: 13, mark: 10 });
    expect(days.at(-1)).toMatchObject({ isToday: true, score: { met: 3, decided: 3, open: 2, perfect: null } });
  });

  it("a trading day you never closed misses Day closed (audit P1-3)", () => {
    // Your journal started on 2 Nov (Q142), so an unclosed day after it is decided.
    const unjournaled = progressDays({ ...input, journalStart: "2026-11-02", entries: input.entries.filter((e) => e.day !== "2026-11-12") });
    const day = unjournaled.find((d) => d.date === "2026-11-12")!;
    expect(day.checks.find((c) => c.rule === "day-closed")?.outcome).toBe("missed");
    expect(day.score.perfect).toBe(false);
  });

  it("a day closed afterwards still misses Day closed, and doesn't extend the streak (no backfill)", () => {
    const late = progressDays({
      ...input,
      journalStart: "2026-11-02",
      entries: input.entries.map((e) => (e.day === "2026-11-12" ? { ...e, closedAt: "2026-11-14T09:00:00Z" } : e)),
    });
    const day = late.find((d) => d.date === "2026-11-12")!;
    expect(day.checks.find((c) => c.rule === "day-closed")?.outcome).toBe("missed");
    expect(day.journaled).toBe(false);
  });

  it("a trading day left unjournaled breaks the discipline streak (audit P2-1)", () => {
    const unjournaled = progressDays({ ...input, entries: input.entries.filter((e) => e.day !== "2026-11-12") });
    // 12 Nov had a trade, so the run restarts after it: 13–18 Nov is four weekdays.
    expect(progressSummary(unjournaled).streak).toMatchObject({ current: 4, best: 8 });
  });
});

describe("todayJournalBy (D10: Today without the 13-week read)", () => {
  const cases: [string, Partial<ProgressInput>][] = [
    ["a late plan saved before the first entry", {}],
    ["a plan saved on time", { entries: [{ day: "2026-11-19", planFirstSavedAt: "2026-11-19T06:40:00Z", closedAt: null }] }],
    ["a plan saved after the first entry", { entries: [{ day: "2026-11-19", planFirstSavedAt: "2026-11-19T09:00:00Z", closedAt: null }] }],
    ["no plan yet, with a trade", { entries: [] }],
    ["no plan and no trade", { entries: [], trades: [] }],
    ["a closed day", { entries: [{ day: "2026-11-19", planFirstSavedAt: null, closedAt: "2026-11-19T10:00:00Z" }], trades: [] }],
    ["no journal yet", { entries: [], journalStart: null }],
    ["the rule turned off", { rules: RULES.map((r) => (r.key === "journal-by" ? { ...r, enabled: false } : r)) }],
  ];
  it.each(cases)("reads the same as Progress: %s", (_, over) => {
    const input = { ...BASE, ...over };
    const full = progressDays(input).at(-1)!.checks.find((c) => c.rule === "journal-by") ?? null;
    const { timeZone, today, now, journalStart, rules, risk } = input;
    expect(todayJournalBy({ timeZone, today, now, journalStart, rules, risk, entry: input.entries.find((e) => e.day === today) ?? null, openedAt: input.trades.map((t) => t.openedAt) })).toEqual(full);
  });
});
