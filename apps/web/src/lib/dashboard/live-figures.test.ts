import { describe, expect, it } from "vitest";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import { LAB_GRADED } from "@/lab/dashboard-figures";
import { labTradeOf, realisedTradeOf } from "@/lab/reports-data";
import { TRADE_ROWS } from "@/lab/trades-data";
import { balanceAtStep, ledgerSteps } from "@chartemis/core";
import { realisedTradeOf as appFills } from "@/lib/analytics/fills";
import { liveDashboardFigures } from "./live-figures";
import { calendarMonth } from "./figures";

const rows = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
const trades: LiveTrade[] = rows.map((t) => ({ ...t, accountId: "a" }));
const account = (id: string, currency: string, baseBalance = 100_000) => ({ id, currency, baseBalance, breakevenR: 0.1 }) as unknown as Dataset["accounts"][number];
const gradeOf = new Map(LAB_GRADED.map((g) => [g.trade.openedAt, g]));
const fills = new Map(rows.map((t) => [t.id, realisedTradeOf(t.row)]));
const ledger = (balance = 100_000) => new Map([["a", { balanceBefore: () => balance }]]);

function dataset(accounts: Dataset["accounts"]): Dataset {
  return {
    trades,
    accounts,
    timeZone: "Europe/London",
    capped: false,
    sources: { symbols: [], models: [], tagCategories: [], sessions: [], windows: [] },
    tagIndex: new Map(),
    unreadableGrades: 0,
    riskChecks: new Map(),
    emotions: new Map(),
    grades: new Map(rows.flatMap((t) => (gradeOf.has(t.row.fixture.openedAt) ? [[t.id, gradeOf.get(t.row.fixture.openedAt)!] as const] : []))),
  };
}

describe("the live Dashboard's figures (5B-ii)", () => {
  it("on the fixture month equal the lab's (fixtures.md Health)", () => {
    const { figures: f, startBalance, balanceNote } = liveDashboardFigures(dataset([account("a", "USD")]), trades, ledger(), { fills });
    expect(Math.round(f.health.score!)).toBe(93);
    expect(f.maxDrawdown!.pct).toBeCloseTo(-1.139, 3);
    expect(Math.round(f.discipline.score!)).toBe(91);
    expect(startBalance).toBe(100_000);
    expect(balanceNote).toBeNull();
    // P1-3: Recent trades carry stored letter grades directly from the analytics dataset.
    expect(f.recent.length).toBeGreaterThan(0);
    expect(f.recent.some((r) => r.graded && r.letter !== null)).toBe(true);
    // P1-5 / D2: Calendar month carries Day win rate (5 winning days of 12 = 41.67%).
    const nov = calendarMonth(f.daily, 2026, 11);
    expect(nov.tradingDays).toBe(12);
    expect(nov.dayWinPct).toBeCloseTo((5 / 12) * 100, 10);
  });

  it("without fills each trade counts whole at its close (−1.11%)", () => {
    expect(liveDashboardFigures(dataset([account("a", "USD")]), trades, ledger()).figures.maxDrawdown!.pct).toBeCloseTo(-1.106, 3);
  });

  it("a period that starts later opens on the ledger's balance before its first close", () => {
    const later = trades.filter((t) => t.day >= "2026-11-16");
    const seen: Date[] = [];
    const { figures } = liveDashboardFigures(dataset([account("a", "USD")]), later, new Map([["a", { balanceBefore: (at: Date) => (seen.push(at), 101_000) }]]));
    expect(seen).toEqual([later[0]!.closedAt]);
    expect(figures.balance!.start).toBe(101_000);
  });

  it("sums the selected accounts; an account with no ledger opens on its base balance", () => {
    expect(liveDashboardFigures(dataset([account("a", "USD"), account("b", "USD", 50_000)]), trades, ledger()).figures.balance!.start).toBe(150_000);
  });

  it("an unread ledger leaves out the balance, drawdown and money axes, never the base balance", () => {
    const { figures: f, balanceNote, startBalance } = liveDashboardFigures(dataset([account("a", "USD")]), trades, null);
    expect(f.balance).toBeNull();
    expect(f.maxDrawdown).toBeNull();
    for (const key of ["maxDrawdown", "recoveryFactor", "consistency"]) expect(f.health.axes.find((a) => a.key === key)!.score).toBeNull();
    expect(balanceNote).toMatch(/couldn't be read/);
    // % still has its base (Q30).
    expect(startBalance).toBe(100_000);
  });

  it("with filters other than dates there's no balance line, and it says why", () => {
    const { figures, balanceNote } = liveDashboardFigures(dataset([account("a", "USD")]), trades, ledger(), { filtered: true });
    expect(figures.balance).toBeNull();
    expect(figures.maxDrawdown).not.toBeNull();
    expect(balanceNote).toMatch(/no filters other than dates/);
  });

  it("mixed currencies: no balance and no money axes (Q93)", () => {
    const { figures: f, startBalance } = liveDashboardFigures(dataset([account("a", "USD"), account("b", "EUR")]), trades, ledger());
    expect(f.balance).toBeNull();
    expect(f.maxDrawdown).toBeNull();
    expect(startBalance).toBeNull();
    expect(f.health.axes.find((a) => a.key === "consistency")!.score).toBeNull();
  });

  it("the app's own fills path (legs → fills.ts) reproduces fixtures.md Health on the fixture month", () => {
    const legFills = new Map(
      rows.map((t) => {
        const legs = t.row.page.executions.map((e, i) => ({ side: e.side.toLowerCase(), at: `${t.day}T${e.time}:00Z`, price: e.price, lots: e.lots, sort: i }));
        return [t.id, appFills({ direction: t.direction, lots: t.lots, gross: t.gross, commission: t.commission }, legs)!] as const;
      }),
    );
    for (const f of legFills.values()) expect(f).not.toBeNull();
    const { figures: f } = liveDashboardFigures(dataset([account("a", "USD")]), trades, ledger(), { fills: legFills });
    expect(f.maxDrawdown!.pct).toBeCloseTo(-1.139, 3);
    expect(f.maxDrawdown!.money).toBeCloseTo(-1_182.725, 2);
    expect(Math.round(f.health.score!)).toBe(93);
  });

  it("a payout inside the period lowers the balance line but is never a drawdown (Q86); a reset restarts the drawdown (Q81)", () => {
    const tz = "Europe/London";
    const input = (transactions: { kind: "payout" | "reset" | "fee"; amount: number; date: string }[]) => ({
      start: 100_000,
      trades: trades.map((t) => ({ tradeType: "live" as const, closedAt: t.closedAt, net: t.net })),
      transactions,
      now: new Date("2026-11-30T00:00:00Z"),
      timeZone: tz,
      dayReset: null,
    });
    const ledgerOf = (transactions: Parameters<typeof input>[0]) => {
      const i = input(transactions);
      const steps = ledgerSteps(i);
      const resets = steps.filter((x) => x.kind === "reset").map((x) => x.at);
      return new Map([
        [
          "a",
          {
            balanceBefore: (at: Date) => balanceAtStep(steps, 100_000, at.getTime() - 1),
            balanceAt: (at: Date) => balanceAtStep(steps, 100_000, at.getTime()),
            lastResetBy: (at: Date) => {
              const r = resets.filter((x) => x <= at.getTime()).at(-1);
              return r === undefined ? null : new Date(r);
            },
          },
        ],
      ]);
    };
    const plain = liveDashboardFigures(dataset([account("a", "USD")]), trades, ledgerOf([]), { fills });
    const paid = liveDashboardFigures(dataset([account("a", "USD")]), trades, ledgerOf([{ kind: "payout", amount: 5_000, date: "2026-11-14" }]), { fills });
    expect(paid.figures.balance!.points.at(-1)!.balance).toBeCloseTo(plain.figures.balance!.points.at(-1)!.balance - 5_000, 6);
    // The payout lowers the peak alike: the deepest fall in money is the same.
    expect(paid.figures.maxDrawdown!.money).toBeCloseTo(plain.figures.maxDrawdown!.money, 6);
    expect(paid.drawdownNote).toBeNull();

    const reset = liveDashboardFigures(dataset([account("a", "USD")]), trades, ledgerOf([{ kind: "reset", amount: 0, date: "2026-11-14" }]), { fills });
    expect(reset.drawdownNote).toMatch(/reset on 2026-11-1[34]/);
    // From the reset the balance restarts at the base, and the fall before it (5 → 12 Nov) no longer counts.
    expect(reset.figures.balance!.points.find((p) => p.label === "16 Nov")!.balance).toBeLessThan(100_000 + 2_000);
    expect(reset.figures.maxDrawdown!.from).not.toBe("5 Nov");
  });
});
