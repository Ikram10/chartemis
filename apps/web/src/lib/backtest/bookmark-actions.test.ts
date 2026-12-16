import { BOOKMARK_PROBLEMS } from "@chartemis/core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const rpc = vi.fn();
const instruments = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    rpc: (...a: unknown[]) => rpc(...a),
    from: () => ({ select: () => ({ is: () => instruments() }) }),
  }),
}));

const { saveBookmark } = await import("./bookmark-actions");

const ID = "11111111-1111-4111-8111-111111111111";
const GOOD = { at: "2026-03-17T10:35", zone: "Europe/London", symbol: "EURUSD", timeframe: "M5", chartUrl: null, skipped: [], next: null, openTrade: null };

beforeEach(() => {
  requireUser.mockReset().mockResolvedValue({ id: "u" });
  rpc.mockReset().mockResolvedValue({ data: 2, error: null });
  instruments.mockReset().mockResolvedValue({ data: [{ symbol: "EURUSD" }], error: null });
});

describe("saveBookmark (0040)", () => {
  it("a signed-out caller never reads or writes", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(saveBookmark(ID, 1, GOOD)).rejects.toThrow("NEXT_REDIRECT");
    expect(instruments).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses unreadable input before any read", async () => {
    for (const [id, rev, b] of [["nope", 1, GOOD], [ID, -1, GOOD], [ID, 1.5, GOOD], [ID, "1", GOOD], [ID, 1, { ...GOOD, extra: 1 }], [ID, 1, null]] as const) {
      expect((await saveBookmark(id, rev, b)).ok).toBe(false);
    }
    expect(instruments).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("checks core's problems on your active instruments before writing", async () => {
    expect(await saveBookmark(ID, 1, { ...GOOD, symbol: "XAUUSD" })).toEqual({ ok: false, message: BOOKMARK_PROBLEMS.symbol });
    expect(await saveBookmark(ID, 1, { ...GOOD, chartUrl: "javascript:alert(1)" })).toEqual({ ok: false, message: BOOKMARK_PROBLEMS.chartUrl });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("saves on the rev it was based on and returns the new one", async () => {
    const res = await saveBookmark(ID, 1, GOOD);
    expect(res).toMatchObject({ ok: true, rev: 2 });
    expect(rpc).toHaveBeenCalledWith("save_session_bookmark", { p_session: ID, p_rev: 1, p_body: GOOD });
  });

  it("a stale rev, an archived session and other errors in plain words", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "40001", message: "Changed elsewhere" } });
    expect(await saveBookmark(ID, 1, GOOD)).toMatchObject({ ok: false, conflict: true, message: expect.stringMatching(/another tab or on another device/) });
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "This session is archived. Restore it to change it." } });
    expect(await saveBookmark(ID, 1, GOOD)).toEqual({ ok: false, message: "This session is archived. Restore it to change it." });
    rpc.mockResolvedValue({ data: null, error: { code: "23514", message: "new row violates check constraint \"x\"" } });
    const other = await saveBookmark(ID, 1, GOOD);
    expect(other.ok).toBe(false);
    expect(!other.ok && other.message).not.toMatch(/constraint/);
  });
});
