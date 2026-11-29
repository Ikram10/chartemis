import { describe, expect, it } from "vitest";
import type { Dataset, LiveTrade } from "@/lib/analytics/dataset";
import { LAB_GRADED } from "@/lab/dashboard-figures";
import { labTradeOf, realisedTradeOf } from "@/lab/reports-data";
import { TRADE_ROWS } from "@/lab/trades-data";
import { liveDashboardFigures } from "./live-figures";

const rows = TRADE_ROWS.map(labTradeOf).sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
const trades: LiveTrade[] = rows.map((t) => ({ ...t, accountId: "a" }));
const account = (id: string, currency: string, baseBalance = 100_000) => ({ id, currency, baseBalance, breakevenR: 0.1 }) as unknown as Dataset["accounts"][number];
const gradeOf = new Map(LAB_GRADED.map((g) => [g.trade.openedAt, g]));

function dataset(accounts: Dataset["accounts"]): Dataset {
  return {
    trades,
    accounts,
    timeZone: "Europe/London",
    capped: false,
    sources: { symbols: [], models: [], tagCategories: [], sessions: [], windows: [] },
    tagIndex: new Map(),
    fills: new Map(rows.map((t) => [t.id, realisedTradeOf(t.row)])),
    grades: new Map(rows.flatMap((t) => (gradeOf.has(t.row.fixture.openedAt) ? [[t.id, gradeOf.get(t.row.fixture.openedAt)!] as const] : []))),
  };
}

describe("the live Dashboard's figures (5B-ii)", () => {
  it("on the fixture month equal the lab's (fixtures.md Health)", () => {
    const f = liveDashboardFigures(dataset([account("a", "USD")]), trades, new Map([["a", { balanceBefore: () => 100_000 }]]));
    expect(Math.round(f.health.score!)).toBe(93);
    expect(f.maxDrawdown!.pct).toBeCloseTo(-1.139, 3);
    expect(Math.round(f.discipline.score!)).toBe(91);
  });

  it("a period that starts later opens on the ledger's balance before its first close (payouts and resets counted there)", () => {
    const later = trades.filter((t) => t.day >= "2026-11-16");
    const seen: Date[] = [];
    const f = liveDashboardFigures(dataset([account("a", "USD")]), later, new Map([["a", { balanceBefore: (at: Date) => (seen.push(at), 101_000) }]]));
    expect(seen).toEqual([later[0]!.closedAt]);
    expect(f.balance!.start).toBe(101_000);
  });

  it("sums the selected accounts; an account with no ledger opens on its base balance", () => {
    const f = liveDashboardFigures(dataset([account("a", "USD"), account("b", "USD", 50_000)]), trades, new Map([["a", { balanceBefore: () => 100_000 }]]));
    expect(f.balance!.start).toBe(150_000);
  });

  it("mixed currencies: no balance and no money axes (Q93)", () => {
    const f = liveDashboardFigures(dataset([account("a", "USD"), account("b", "EUR")]), trades, new Map());
    expect(f.balance).toBeNull();
    expect(f.maxDrawdown).toBeNull();
    expect(f.health.axes.find((a) => a.key === "consistency")!.score).toBeNull();
  });
});
