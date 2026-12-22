import { CTRADER_COLUMNS, INSTRUMENTS_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_LONDON_NY } from "@chartemis/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** The import preview's moved-stop question (premium plan D4, part 2) and what Import then saves. */
const id = "11111111-1111-4111-8111-111111111111";
const rpc = vi.fn();
const tables: Record<string, unknown[]> = {};
let accountType = "live";
let failTrades = false;
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/user", () => ({ requireUser: async () => ({ id }) }));
vi.mock("@/lib/accounts/data", () => ({
  loadAccount: async () => ({ status: "active", currency: "USD", baseBalance: 95_000, typeId: accountType }),
  loadAccountTypes: async () => [{ id: "live", category: "personal" }, { id: "bt", category: "backtest" }],
}));
vi.mock("@/lib/accounts/selection", () => ({ backtestTypeIds: () => new Set(["bt"]) }));
vi.mock("@/lib/settings/data", () => ({
  loadTradingSettings: async () => ({ settings: TRADING_TEMPLATE_LONDON_NY, instruments: INSTRUMENTS_TEMPLATE_LONDON_NY.map((i) => ({ ...i, id })) }),
}));
vi.mock("@/lib/fx/ecb", () => ({ ecbDaysFor: async () => [] }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc,
    from: (table: string) => {
      const q: Record<string, unknown> = { data: tables[table] ?? [], error: null };
      for (const m of ["select", "eq", "in", "is", "not", "order", "range", "maybeSingle"]) q[m] = () => q;
      // The balance read asks for closed_at; the de-dupe read for position_id.
      q.select = (cols: string) => {
        if (table === "trades" && cols.includes("closed_at")) {
          q.data = tables.closed ?? [];
          if (failTrades) Object.assign(q, { data: null, error: { code: "x" } });
        }
        return q;
      };
      return q;
    },
  }),
}));
const { importFile, previewImportFile } = await import("./actions");

// EUR/USD long, 3 lots, +20 pips. File stop 0.5 pip under entry ($15 risk, 0.016% of 95,000).
const row = (pos: string, stop: string) => `${pos},EURUSD.raw,Buy,3,2026-11-19T10:42:00,1.08425,2026-11-19T11:57:00,1.08625,600,-15,0,585,${stop},1.08625,,,,ctrader`;
const file = (...rows: string[]) => [CTRADER_COLUMNS.join(","), ...rows].join("\n");
const preview = async (text: string) => {
  const r = await previewImportFile(text, id);
  if (!r.ok) throw new Error(r.message);
  return r.preview;
};
const saved = () => rpc.mock.calls.find((c) => c[0] === "import_trades")![1].p_import.trades[0];
const confirmed = () => rpc.mock.calls.find((c) => c[0] === "confirm_trade_stops")?.[1].p_stops;

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: id, error: null });
  for (const k of Object.keys(tables)) delete tables[k];
  accountType = "live";
  failTrades = false;
});

describe("the preview", () => {
  it("asks about a file stop that looks moved, with the R it would give", async () => {
    const [t] = (await preview(file(row("9", "1.08420")))).fresh;
    expect(t!.moved).toMatchObject({ check: { reason: "small-risk", thresholdPct: 0.25 } });
    expect(t!.moved!.r).toBeCloseTo(585 / 15, 6);
  });
  it("doesn't ask about an ordinary stop", async () => {
    expect((await preview(file(row("9", "1.08325")))).fresh[0]!.moved).toBeUndefined();
  });
  it("measures risk on the balance before the trade opened, not the starting one", async () => {
    // $240 risk is 0.253% of 95,000 (just allowed) but 0.24% of 100,000, after an earlier +5,000.
    const text = file(row("9", "1.08345"));
    expect((await preview(text)).fresh[0]!.moved).toBeUndefined();
    tables.closed = [{ id: "p", position_id: "1", closed_at: "2026-11-01T10:00:00Z", net: 5_000 }];
    expect((await preview(text)).fresh[0]!.moved).toMatchObject({ check: { reason: "small-risk" } });
  });
  it("an unread balance never blocks the preview: only the one-step check is left", async () => {
    failTrades = true;
    expect((await preview(file(row("9", "1.08400")))).fresh[0]!.moved).toBeUndefined();
    expect((await preview(file(row("9", "1.08420")))).fresh[0]!.moved).toMatchObject({ check: { reason: "under-one-step" } });
  });
  it("doesn't ask on a backtest account", async () => {
    accountType = "bt";
    expect((await preview(file(row("9", "1.08420")))).fresh[0]!.moved).toBeUndefined();
  });
});

describe("Import", () => {
  const text = file(row("9", "1.08420"));
  it("left alone, the file's stop is saved and stays unconfirmed", async () => {
    expect((await importFile(text, id, "h.csv", {})).ok).toBe(true);
    expect(saved().stop).toBe(1.0842);
    expect(confirmed()).toBeUndefined();
  });
  it("a typed initial stop replaces the file's, with its R, and is confirmed", async () => {
    expect((await importFile(text, id, "h.csv", { 9: 1.08325 })).ok).toBe(true);
    expect(saved()).toMatchObject({ stop: 1.08325, rStatus: "ok" });
    expect(saved().r).toBeCloseTo(585 / 300, 6);
    expect(confirmed()).toEqual([{ position_id: "9", stop: 1.08325 }]);
  });
  it("Keep file stop confirms the file's own stop", async () => {
    await importFile(text, id, "h.csv", { 9: 1.0842 });
    expect(saved().stop).toBe(1.0842);
    expect(confirmed()).toEqual([{ position_id: "9", stop: 1.0842 }]);
  });
  it("refuses a typed stop on the profit side", async () => {
    expect(await importFile(text, id, "h.csv", { 9: 1.09 })).toMatchObject({ ok: false, message: expect.stringContaining("Position 9") });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("a stop already kept in the journal is never replaced by a typed one", async () => {
    tables.trades = [{ id, position_id: "9", hand_edited: true, stop: 1.083, stop_source: "typed", target: null }];
    await importFile(text, id, "h.csv", { 9: 1.08325 });
    expect(saved().stop).toBe(1.083);
    expect(confirmed()).toBeUndefined();
  });
  it("says how many winners were saved with no R", async () => {
    expect(await importFile(text, id, "h.csv", {})).toMatchObject({ noRWinners: null });
    rpc.mockClear();
    expect(await importFile(file(row("9", "")), id, "h.csv", {})).toMatchObject({ noRWinners: { total: 1, needStop: 1, noRate: 0 } });
  });
});
