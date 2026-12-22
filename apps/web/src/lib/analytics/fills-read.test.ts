import { beforeEach, describe, expect, it, vi } from "vitest";
import { BALANCE_COLUMNS } from "@/lib/trades/history";
import type { LiveTrade } from "./dataset";

/** The two reads after the figures, by the real helpers over a stub database: fills, then the trades as they are now. */
type Row = Record<string, unknown> & { id: string };
let rows: Row[];
const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a), from: (table: string) => ({ select: () => ({ in: (_: string, ids: string[]) => chain(table, ids) }) }) }) }));
vi.mock("./dataset", () => ({ byTradeIds: async (ids: string[], page: (ids: string[]) => (f: number, t: number) => Promise<{ data: unknown[] }>) => (await page(ids)(0, 999)).data }));

const legsOf = (id: string) => [
  { id: `${id}-0`, trade_id: id, side: "buy", at: "2026-03-02T09:00:00Z", price: 1.08, lots: 1, sort: 0 },
  { id: `${id}-1`, trade_id: id, side: "sell", at: "2026-03-02T10:00:00Z", price: 1.082, lots: 1, sort: 1 },
];
const chain = (table: string, ids: string[]) => {
  const answer = { order: () => answer, range: async () => ({ data: table === "trade_legs" ? ids.flatMap(legsOf) : rows.filter((r) => ids.includes(r.id)) }) };
  return answer;
};

const { loadFills } = await import("./fills-read");
const row = (i: number): Row => ({ id: `t${i}`, account_id: "a", direction: "long", lots: 1, gross: 200, commission: 5, swap: 0, net: 195, r: 1.95, risk: 100, pips: 20, planned_r: null, opened_at: "2026-03-02T09:00:00+00:00", closed_at: "2026-03-02T10:00:00+00:00", updated_at: "2026-03-03T00:00:00Z" });
const read = (r: Row) => ({ ...r, accountId: "a", openedAt: new Date(r.opened_at as string), closedAt: new Date(r.closed_at as string) }) as unknown as LiveTrade;

beforeEach(() => {
  rpc.mockReset().mockImplementation(async (name: string) => ({
    error: null,
    data: { more: false, trades: name === "history_fills" ? rows.map((r) => [r.id, legsOf(r.id).map((l) => [l.side, l.at, l.price, l.lots, l.sort])]) : rows.map((r) => BALANCE_COLUMNS.map((c) => r[c])) },
  }));
});

// 100 trades' fills are read by id, 101 with the whole history.
describe.each([100, 101])("loadFills on %i trades", (n) => {
  let figures: LiveTrade[];
  beforeEach(() => {
    rows = Array.from({ length: n }, (_, i) => row(i));
    figures = rows.map(read);
  });

  it("gives every trade's fills when none changed", async () => {
    expect((await loadFills(figures))?.size).toBe(n);
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(n > 100 ? ["history_fills", "history_balances"] : []);
  });

  // The save time never moves here: a slow save can carry an earlier one than the last (Codex, #267).
  it.each([{ gross: 100 }, { lots: 2 }, { commission: 6 }, { net: 100 }, { direction: "short" }, { closed_at: "2026-03-02T11:00:00+00:00" }, { opened_at: "2026-03-02T08:00:00+00:00" }])("is null when a trade was saved in between: %o", async (edit) => {
    rows[3] = { ...rows[3]!, ...edit };
    expect(await loadFills(figures)).toBeNull();
  });

  it("is null when a trade is no longer there", async () => {
    rows.splice(3, 1);
    expect(await loadFills(figures)).toBeNull();
  });
});
