import { settingsPayload, TRADING_TEMPLATE_LONDON_NY } from "@chartemis/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const requireUser = vi.fn();
const revalidatePath = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const { saveInstruments, saveTradingSettings } = await import("./actions");

const doc = () => JSON.parse(JSON.stringify(settingsPayload(TRADING_TEMPLATE_LONDON_NY)));
const row = { id: "0b6c1c7e-3f1a-4c2b-9d7e-1a2b3c4d5e6f", symbol: "EURUSD", label: "EUR/USD", assetClass: "forex", pipSize: 0.0001, pipValue: { kind: "fixed", amount: 10 }, costs: { commissionPerUnit: null, feePerTrade: null, notionalPct: null }, archived: false };

beforeEach(() => {
  rpc.mockReset();
  requireUser.mockReset().mockResolvedValue({ id: "u", email: "u@example.invalid" });
  revalidatePath.mockReset();
});

describe("saveTradingSettings", () => {
  it("checks the user before anything else: a signed-out caller never reaches the database", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(saveTradingSettings(doc(), 0)).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves the rebuilt document and refreshes the layout", async () => {
    rpc.mockResolvedValue({ data: 3, error: null });
    expect(await saveTradingSettings({ ...doc(), extra: 1 }, 2)).toEqual({ ok: true, rev: 3 });
    expect(rpc).toHaveBeenCalledWith("save_trading_settings", { p_settings: doc(), p_rev: 2 });
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("refuses unreadable input and a bad rev without calling the database", async () => {
    expect(await saveTradingSettings({ risk: 1 }, 0)).toMatchObject({ ok: false, conflict: true });
    expect(await saveTradingSettings(doc(), -1)).toMatchObject({ ok: false, conflict: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a document core's checks refuse, in core's words", async () => {
    const d = doc();
    d.risk.discretionRiskPct = 2;
    const r = await saveTradingSettings(d, 0);
    expect(r).toMatchObject({ ok: false, conflict: true });
    expect(!r.ok && r.message).toContain("Discretionary risk can't be above your risk per trade.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps a stale rev (40001) to a conflict, and a refusal to plain words", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "40001", message: "Changed elsewhere" } });
    expect(await saveTradingSettings(doc(), 0)).toMatchObject({ ok: false, conflict: true, message: expect.stringContaining("another tab") });
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: 'new row violates check constraint "x"' } });
    const r = await saveTradingSettings(doc(), 0);
    expect(!r.ok && r.message).not.toMatch(/constraint/);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("saveInstruments", () => {
  it("saves a valid list", async () => {
    rpc.mockResolvedValue({ data: 1, error: null });
    expect(await saveInstruments([row], 0)).toEqual({ ok: true, rev: 1 });
    expect(rpc).toHaveBeenCalledWith("save_instruments", { p_rows: [row], p_rev: 0 });
  });

  it("refuses a problem on an active row but not on an archived one", async () => {
    rpc.mockResolvedValue({ data: 2, error: null });
    expect(await saveInstruments([{ ...row, pipSize: 0 }], 1)).toMatchObject({ ok: false, conflict: true });
    expect(await saveInstruments([{ ...row, pipSize: 0, archived: true }], 1)).toEqual({ ok: true, rev: 2 });
  });

  it("caps the whole list, archived rows included", async () => {
    const rows = Array.from({ length: 501 }, (_, i) => ({ ...row, id: `0b6c1c7e-3f1a-4c2b-9d7e-${String(i).padStart(12, "0")}`, symbol: `S${i}`, archived: true }));
    expect(await saveInstruments(rows, 1)).toMatchObject({ ok: false, message: expect.stringContaining("archived ones included") });
    expect(rpc).not.toHaveBeenCalled();
  });
});
