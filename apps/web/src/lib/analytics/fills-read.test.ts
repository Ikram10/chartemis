import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveTrade } from "./dataset";

const legs = [
  { side: "buy", at: "2026-03-02T09:00:00Z", price: 1.08, lots: 1, sort: 0 },
  { side: "sell", at: "2026-03-02T10:00:00Z", price: 1.082, lots: 1, sort: 1 },
];
const byTradeIds = vi.fn(async (ids: readonly string[]) => ids.flatMap((trade_id) => legs.map((l) => ({ ...l, id: `${trade_id}-${l.sort}`, trade_id }))));
const loadFillHistory = vi.fn();
const tradesUnchanged = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("./dataset", () => ({ byTradeIds: (ids: readonly string[]) => byTradeIds(ids) }));
vi.mock("@/lib/trades/history-read", () => ({ loadFillHistory: (...a: unknown[]) => loadFillHistory(...a), tradesUnchanged: () => tradesUnchanged() }));

const { loadFills } = await import("./fills-read");
const trades = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, accountId: "a", direction: "long", lots: 1, gross: 200, commission: 5 }) as unknown as LiveTrade);

beforeEach(() => {
  loadFillHistory.mockReset().mockImplementation(async () => new Map(trades(101).map((t) => [t.id, legs])));
  tradesUnchanged.mockReset().mockResolvedValue(true);
});

describe("loadFills", () => {
  // 100 trades' fills are read by id, 101 with the whole history.
  for (const n of [100, 101]) {
    it(`gives ${n} trades' fills when no trade changed`, async () => {
      expect((await loadFills(trades(n)))?.size).toBe(n);
      expect(loadFillHistory).toHaveBeenCalledTimes(n > 100 ? 1 : 0);
    });

    it(`never splits ${n} trades' old results by new fills`, async () => {
      tradesUnchanged.mockResolvedValue(false);
      expect(await loadFills(trades(n))).toBeNull();
    });
  }

  it("refuses a history that lacks a trade", async () => {
    loadFillHistory.mockResolvedValue(new Map(trades(100).map((t) => [t.id, legs])));
    expect(await loadFills(trades(101))).toBeNull();
  });
});
