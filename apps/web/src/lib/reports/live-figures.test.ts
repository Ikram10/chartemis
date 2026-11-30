import { describe, expect, it } from "vitest";
import type { GradeSnapshot, TradingModel } from "@chartemis/core";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import { liveBalances } from "@/lib/dashboard/live-figures";
import type { GradedItem } from "@/lib/grading/figures";
import { STARTING_BALANCE } from "@/lab/fixtures";
import { LAB_REPORTS } from "@/lab/reports-figures";
import { dayStats, labTradeOf, realisedTradeOf } from "@/lab/reports-data";
import { TRADE_ROWS } from "@/lab/trades-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";
import { liveModelsReport, liveReportsFigures, liveTagReport } from "./live-figures";
import { reportCategories } from "./live-categories";

const rows = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
const trades: LiveTrade[] = rows.map((t) => ({ ...t, accountId: "a" }));
const fills = new Map(rows.map((t) => [t.id, realisedTradeOf(t.row)]));
const before = new Map(rows.map((t) => [t.closedAt.getTime(), t.row.fixture.balanceAfter - t.row.fixture.net]));
const account = (id: string, currency: string, baseBalance = STARTING_BALANCE) => ({ id, currency, baseBalance, breakevenR: 0.1 }) as unknown as Dataset["accounts"][number];
const dataset = (accounts: Dataset["accounts"], grades: Dataset["grades"] = new Map()): Dataset => ({
  trades,
  accounts,
  timeZone: "Europe/London",
  capped: false,
  sources: { symbols: [], models: [], tagCategories: [], sessions: [], windows: [] },
  tagIndex: new Map(),
  unreadableGrades: 0,
  riskChecks: new Map(),
  emotions: new Map(),
  grades,
});
/** The fixture's own ledger: the balance before each close (the first close's is the opening balance). */
const ledger = new Map([["a", { balanceBefore: (at: Date) => before.get(at.getTime()) ?? STARTING_BALANCE }]]);

describe("the live Reports figures (5C-ii)", () => {
  it("on the fixture month equal the lab's, drawdown fill by fill (fixtures.md, Checkpoint A)", () => {
    const balances = liveBalances(dataset([account("a", "USD")]), trades, ledger);
    const f = liveReportsFigures(trades, balances, { fills, dailyStopPct: LAB_SETTINGS.risk.dailyStopPct, loggedDays: dayStats().loggedDays });
    expect(f).toEqual(LAB_REPORTS);
    expect(f.stats.net.r).toBeCloseTo(10.57, 2);
    expect(f.drawdown!.maxPct).toBeCloseTo(-1.139, 3);
    expect(f.drawdown!.max.r).toBeCloseTo(-1.18, 2);
    expect(f.drawdown!.episodes).toBe(5);
    expect(f.drawdown!.recoveryFactor).toBeCloseTo(8.92, 2);
  });

  it("with mixed currencies leaves out the base for %, the drawdown and the daily drawdown (Q93)", () => {
    const balances = liveBalances(dataset([account("a", "USD"), account("b", "EUR")]), trades, ledger);
    const f = liveReportsFigures(trades, balances, { fills });
    expect(balances.startBalance).toBeNull();
    expect(f.drawdown).toBeNull();
    expect(f.dailyDrawdown).toBeNull();
    expect(f.stats.net.r).toBeCloseTo(10.57, 2);
  });

  it("an unread ledger leaves out every balance figure, never guessed from the base balance", () => {
    const balances = liveBalances(dataset([account("a", "USD")]), trades, null);
    const f = liveReportsFigures(trades, balances, { fills });
    expect(balances.startBalance).toBe(STARTING_BALANCE);
    expect(f.drawdown).toBeNull();
    expect(f.dailyDrawdown).toBeNull();
  });

  it("with a filter other than dates the daily drawdown is left out (a day's start counts every trade that day)", () => {
    const balances = liveBalances(dataset([account("a", "USD")]), trades, ledger, true);
    const f = liveReportsFigures(trades, balances, { fills, filtered: true });
    expect(f.dailyDrawdown).toBeNull();
    expect(f.drawdown).not.toBeNull();
  });

  it("logged days are left out when the journal isn't read", () => {
    const f = liveReportsFigures(trades, liveBalances(dataset([account("a", "USD")]), trades, ledger), { fills });
    expect(f.days.loggedDays).toBeNull();
  });

  it("a tag report for a menu category; undefined for one the menu doesn't offer", () => {
    const categories = reportCategories([], []);
    const session = liveTagReport(trades, categories, "session", 0.1)!;
    expect(session.rows.reduce((n, r) => n + r.trades, 0)).toBe(trades.length);
    expect(liveTagReport(trades, categories, "nope", 0.1)).toBeUndefined();
  });
});

/* ------------------------------------------------------------ Models and rules ------------------------------------------------------------ */

const T0 = new Date("2026-11-02T09:00:00Z");
const trade = (id: string, model: string | null, r: number, extra: Partial<LiveTrade> = {}): LiveTrade => ({
  ...trades[0]!,
  id,
  model,
  r,
  net: r * 1000,
  openedAt: T0,
  closedAt: new Date(T0.getTime() + Number(id.slice(1)) * 3_600_000),
  discretionary: false,
  ...extra,
});
const snapshot = (model: string, result: "met" | "missed", r: number, extra: Partial<GradeSnapshot> = {}): GradedItem => ({
  snapshot: {
    discretionary: false,
    model: { id: model },
    gradedAt: "2026-11-03T10:00:00Z",
    r,
    groups: [{ id: "g1", title: "Entry", graded: true, rules: [{ id: "r1", text: "Wait for the sweep", kind: "check", appliesTo: "always", mistakeTag: null, result }, { id: "r-old", text: "Old rule", kind: "check", appliesTo: "always", mistakeTag: null, result: "met" }] }],
    ...extra,
  } as GradedItem["snapshot"],
});
const model = (id: string, name: string, archivedRules: string[] = []): TradingModel => ({
  id,
  name,
  description: "",
  passMark: null,
  minR: null,
  archived: false,
  groups: [{ id: "g1", title: "Entry", graded: true, archived: false, rules: ["r1", "r-old"].map((r) => ({ id: r, text: r, kind: "check" as const, appliesTo: "always" as const, mistakeTagId: null, archived: archivedRules.includes(r) })) }],
});

describe("the live Models report (5C-ii)", () => {
  const set = [trade("t1", "m1", 2), trade("t2", "m1", -1), trade("t3", "m2", 1), trade("t4", "m1", 1, { discretionary: true })];
  const grades = new Map<string, GradedItem>([
    ["t1", snapshot("m1", "met", 2)],
    ["t2", snapshot("m1", "missed", -1)],
    // Re-graded against m1 although logged on m2: the grade moves with the model it names.
    ["t3", snapshot("m1", "met", 1)],
    ["t4", snapshot("m1", "met", 1, { discretionary: true })],
  ]);
  const report = liveModelsReport(dataset([account("a", "USD")], grades), set, [model("m1", "SLQ", ["r-old"]), model("m2", "Other"), model("m3", "Unused")], 0.1);

  it("lists only models with a trade or a grade in the set", () => {
    expect(report.map((m) => m.name)).toEqual(["SLQ", "Other"]);
  });

  it("leaves discretionary trades and grades out of a model's figures (Q140)", () => {
    const slq = report[0]!;
    expect(slq.trades).toBe(2);
    expect(slq.graded).toBe(3);
  });

  it("kept-rule figures use each trade's own breakeven band", () => {
    const wide = [trade("t5", "m1", 0.15, { breakevenR: 0.2 }), trade("t6", "m1", 0.15)];
    const g = new Map<string, GradedItem>([["t5", snapshot("m1", "met", 0.15)], ["t6", snapshot("m1", "met", 0.15)]]);
    const r1 = liveModelsReport(dataset([account("a", "USD")], g), wide, [model("m1", "SLQ")], 0.1)[0]!.rules.find((r) => r.id === "r1")!;
    // t5 is a breakeven on its ±0.2R band, t6 a win on ±0.1R: one win of two with an R.
    expect(r1.keptWinRatePct).toBe(50);
  });

  it("rules come from the snapshots; an archived rule is marked no longer in the model (Q-D)", () => {
    const rules = report[0]!.rules;
    const r1 = rules.find((r) => r.id === "r1")!;
    expect(r1).toMatchObject({ kept: 2, missed: 1, retired: false });
    expect(r1.costR).toBeCloseTo((-1 - 1.5) * 1, 6);
    expect(rules.find((r) => r.id === "r-old")!.retired).toBe(true);
    expect(rules.at(-1)!.id).toBe("r-old");
  });
});
