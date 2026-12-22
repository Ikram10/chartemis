import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const revalidatePath = vi.fn();
const loadGradingData = vi.fn();
const rpc = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/grading/data", () => ({ loadGradingData: (...a: unknown[]) => loadGradingData(...a) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));

const { confirmStop, confirmStops, correctStop } = await import("./stop-actions");

const ID = "11111111-1111-4111-8111-111111111111";
// A long EUR/USD trade: 1 lot, $10 a pip, +$190 gross, $10 commission, so net $180.
const trade = (patch: Record<string, unknown> = {}) => ({
  rev: 3,
  direction: "Long",
  entry: 1.085,
  lots: 1,
  pipSize: 0.0001,
  pipValuePerLot: 10,
  gross: 190,
  commission: 10,
  swap: 0,
  targetField: 1.088,
  ...patch,
});

beforeEach(() => {
  revalidatePath.mockReset();
  rpc.mockReset().mockResolvedValue({ data: 4, error: null });
  requireUser.mockReset().mockResolvedValue({ id: "u" });
  loadGradingData.mockReset().mockResolvedValue({ trades: { [ID]: trade() } });
});

describe("stop provenance actions (0037)", () => {
  it("a signed-out caller never reads or writes", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(confirmStop(ID, 3)).rejects.toThrow("NEXT_REDIRECT");
    await expect(correctStop(ID, 3, "1.0840")).rejects.toThrow("NEXT_REDIRECT");
    expect(loadGradingData).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses bad input before any read", async () => {
    const bad: [unknown, unknown, unknown][] = [["nope", 3, "1.084"], [ID, 0, "1.084"], [ID, 1.5, "1.084"], [ID, 3, 1.084], [ID, 3, "1".repeat(31)]];
    for (const [id, rev, stop] of bad) expect((await correctStop(id, rev, stop)).ok).toBe(false);
    expect((await confirmStop("nope", 3)).ok).toBe(false);
    for (const rev of [undefined, 0, 1.5, "3"]) expect((await confirmStop(ID, rev)).ok).toBe(false);
    expect(loadGradingData).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("confirms one trade", async () => {
    rpc.mockResolvedValue({ data: 1, error: null });
    expect(await confirmStop(ID, 3)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("confirm_trade_stops", { p_stops: [{ id: ID, rev: 3 }] });
  });

  it("asks for a reload when no stop was confirmed", async () => {
    rpc.mockResolvedValue({ data: 0, error: null });
    expect(await confirmStop(ID, 3)).toMatchObject({ ok: false, conflict: true });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("works risk and R out through core, net of costs, with planned R from the target", async () => {
    expect(await correctStop(ID, 3, "1.0840")).toEqual({ ok: true, rev: 4 });
    const [name, args] = rpc.mock.calls[0]!;
    expect(name).toBe("set_trade_stop");
    expect(args.p_rev).toBe(3);
    // 10 pips × $10 = $100 risk; net $180 → 1.8R; target 30 pips ÷ stop 10 pips = 3R planned.
    expect(args.p.risk).toBeCloseTo(100, 6);
    expect(args.p.r).toBeCloseTo(1.8, 6);
    expect(args.p.plannedR).toBeCloseTo(3, 6);
    expect(revalidatePath).toHaveBeenCalledWith(`/trades/${ID}`);
  });

  it("refuses a stop on the profit side, a stale rev and a trade it can't read", async () => {
    expect(await correctStop(ID, 3, "1.0860")).toEqual({ ok: false, message: "The stop must be on the loss side of the entry." });
    expect(await correctStop(ID, 2, "1.0840")).toMatchObject({ ok: false, conflict: true });
    loadGradingData.mockResolvedValue({ trades: {} });
    expect(await correctStop(ID, 3, "1.0840")).toMatchObject({ ok: false, conflict: true });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("names a missing pip value, and leaves planned R out with no target on the profit side", async () => {
    loadGradingData.mockResolvedValue({ trades: { [ID]: trade({ pipValuePerLot: null }) } });
    expect((await correctStop(ID, 3, "1.0840")).ok).toBe(false);
    loadGradingData.mockResolvedValue({ trades: { [ID]: trade({ targetField: 1.08 }) } });
    await correctStop(ID, 3, "1.0840");
    expect(rpc.mock.calls[0]![1].p.plannedR).toBeNull();
  });

  it("shows a stale rev from SQL as a conflict", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "40001", message: "Changed elsewhere" } });
    expect(await correctStop(ID, 3, "1.0840")).toMatchObject({ ok: false, conflict: true });
  });
});

describe("confirmStops (Confirm all shown)", () => {
  const other = "22222222-2222-4222-8222-222222222222";
  it("confirms each shown trade on the revision it was shown at, and says how many", async () => {
    rpc.mockResolvedValue({ data: 2, error: null });
    expect(await confirmStops([{ id: ID, rev: 3 }, { id: other, rev: 1 }])).toEqual({ ok: true, confirmed: 2 });
    expect(rpc).toHaveBeenCalledWith("confirm_trade_stops", { p_stops: [{ id: ID, rev: 3 }, { id: other, rev: 1 }] });
    expect(revalidatePath).toHaveBeenCalledWith("/trades");
  });
  it("sends at most 500 at a time and adds the counts up", async () => {
    rpc.mockImplementation(async (_n: string, a: { p_stops: unknown[] }) => ({ data: a.p_stops.length, error: null }));
    const many = Array.from({ length: 501 }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, rev: 1 }));
    expect(await confirmStops(many)).toEqual({ ok: true, confirmed: 501 });
    expect(rpc.mock.calls.map((c) => c[1].p_stops.length)).toEqual([500, 1]);
  });
  it("refuses an empty, oversized, repeated or unreadable list before writing", async () => {
    for (const bad of [[], "x", null, [{ id: "nope", rev: 1 }], [{ id: ID, rev: 0 }], [{ id: ID, rev: 1 }, { id: ID, rev: 1 }], Array.from({ length: 20_001 }, () => ({ id: ID, rev: 1 }))]) {
      expect((await confirmStops(bad)).ok).toBe(false);
    }
    expect(rpc).not.toHaveBeenCalled();
  });
  it("a later part that fails still reports what was confirmed", async () => {
    rpc.mockResolvedValueOnce({ data: 500, error: null }).mockResolvedValueOnce({ data: null, error: { code: "XX000", message: "x" } });
    const many = Array.from({ length: 501 }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, rev: 1 }));
    expect(await confirmStops(many)).toMatchObject({ ok: false, confirmed: 500 });
    expect(revalidatePath).toHaveBeenCalledWith("/trades");
  });
});
