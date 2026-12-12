import { CTRADER_COLUMNS, INSTRUMENTS_TEMPLATE_LONDON_NY, TRADING_TEMPLATE_LONDON_NY } from "@chartemis/core";
import { expect, it, vi } from "vitest";

const id = "11111111-1111-4111-8111-111111111111";
const rpc = vi.fn();
const days = vi.fn();
const from = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/user", () => ({ requireUser: async () => ({ id }) }));
vi.mock("@/lib/accounts/data", () => ({ loadAccount: async () => ({ status: "active", currency: "GBP" }) }));
vi.mock("@/lib/settings/data", () => ({ loadTradingSettings: async () => ({
  settings: TRADING_TEMPLATE_LONDON_NY,
  instruments: INSTRUMENTS_TEMPLATE_LONDON_NY.map((i) => ({ ...i, id })),
}) }));
vi.mock("@/lib/fx/ecb", () => ({ ecbDaysFor: () => days() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from, rpc }) }));
const { importFile } = await import("./actions");

const file = [CTRADER_COLUMNS.join(","),
  "9,EURUSD.raw,Sell,10,2026-11-19T10:42:00,1.08425,2026-11-19T11:57:00,1.08225,2000,-50,0,1950,1.08525,1.08225,,,,ctrader",
].join("\n");

function setup(existing: boolean) {
  rpc.mockReset().mockResolvedValue({ data: id });
  from.mockImplementation((table: string) => ({
    select() { return this; },
    eq() { return this; },
    in() { return this; },
    not() { return this; },
    order() { return this; },
    range() { return this; },
    maybeSingle() { return this; },
    data: table === "trades" && existing ? [{ id, position_id: "9", stop: 1.08525 }] : [],
  }));
}

it("refuses an unavailable feed before importing any position", async () => {
  setup(false);
  days.mockResolvedValue([]);
  expect(await importFile(file, id, "history.csv", {})).toMatchObject({ ok: false, message: expect.stringContaining("ECB") });
  expect(rpc).not.toHaveBeenCalled();
});

it("a missing cross cannot remove the R of an existing trade", async () => {
  setup(true);
  days.mockResolvedValue([{ date: "2026-11-18", rates: { USD: 1.25 } }]);
  expect(await importFile(file, id, "history.csv", {})).toMatchObject({ ok: false, message: expect.stringContaining("Position 9") });
  expect(rpc).not.toHaveBeenCalled();
});

it("imports a new unsupported cross without inventing R", async () => {
  setup(false);
  days.mockResolvedValue([{ date: "2026-11-18", rates: { USD: 1.25 } }]);
  expect(await importFile(file, id, "history.csv", {})).toMatchObject({ ok: true });
  expect(rpc.mock.calls[0]![1].p_import.trades[0]).toMatchObject({ r: null, rStatus: "no-pip-value" });
});
