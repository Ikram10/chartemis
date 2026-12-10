import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const revalidatePath = vi.fn();
const rpc = vi.fn();
const RULE = "11111111-1111-4111-8111-111111111111";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => revalidatePath(...a) }));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/settings/data", () => ({ loadTradingSettings: async () => ({ settings: { timeZone: "Europe/London" } }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: (...a: unknown[]) => rpc(...a) }) }));
vi.mock("./live", () => ({ loadReviewRules: async () => [{ id: RULE, text: "Stop placed.", model: "SLQ" }], savedLabel: () => "Sat 14 Nov, 10:20" }));

const { saveWeeklyReview } = await import("./actions");

const draft = (patch: Record<string, unknown> = {}) => ({ keep: " Waiting for the sweep. ", stop: "", try: "", watchRuleId: RULE, ...patch });

beforeEach(() => {
  requireUser.mockReset();
  revalidatePath.mockReset();
  rpc.mockReset();
  rpc.mockResolvedValue({ data: 2, error: null });
});

describe("saveWeeklyReview", () => {
  it("checks the user, rebuilds the input and returns the new rev", async () => {
    const res = await saveWeeklyReview("2026-11-09", 1, draft());
    expect(requireUser).toHaveBeenCalledWith("/review");
    expect(rpc).toHaveBeenCalledWith("save_weekly_review", { p_week: "2026-11-09", p_rev: 1, p: { keep: "Waiting for the sweep.", stop: null, try: null, watchRuleId: RULE } });
    expect(res).toEqual({ ok: true, saved: { keep: "Waiting for the sweep.", stop: "", try: "", watchRuleId: RULE, rev: 2, savedLabel: "Sat 14 Nov, 10:20" } });
    expect(revalidatePath).toHaveBeenCalled();
  });

  it("never reaches the database when signed out", async () => {
    requireUser.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(saveWeeklyReview("2026-11-09", 0, draft())).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses unreadable input before the database", async () => {
    for (const [m, r, d] of [
      ["2026-11-10", 0, draft()],
      ["nope", 0, draft()],
      ["2026-11-09", -1, draft()],
      ["2026-11-09", 1.5, draft()],
      ["2026-11-09", 0, null],
      ["2026-11-09", 0, draft({ keep: 3 })],
      ["2026-11-09", 0, draft({ keep: "x".repeat(2001) })],
      ["2026-11-09", 0, draft({ watchRuleId: "not-a-uuid" })],
    ] as const) {
      const res = await saveWeeklyReview(m, r, d);
      expect(res.ok).toBe(false);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says what is wrong in the page's words", async () => {
    expect(await saveWeeklyReview("2026-11-09", 0, draft({ keep: " ", watchRuleId: null }))).toEqual({ ok: false, message: "Write a line or pick a rule to save the review." });
    expect(await saveWeeklyReview("2026-11-09", 0, draft({ stop: "one\ntwo" }))).toEqual({ ok: false, message: "Stop is one line." });
    expect(await saveWeeklyReview("2026-11-09", 0, draft({ try: "x".repeat(281) }))).toEqual({ ok: false, message: "Try is at most 280 characters." });
    expect(await saveWeeklyReview("2026-11-09", 0, draft({ watchRuleId: "22222222-2222-4222-8222-222222222222" }))).toEqual({ ok: false, message: "Pick one of your active rules." });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps the database's refusals, never its internals", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { code: "40001", message: "Changed elsewhere" } });
    expect(await saveWeeklyReview("2026-11-09", 0, draft())).toEqual({ ok: false, message: expect.stringMatching(/another tab/) });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: "This week can be reviewed from its Friday." } });
    expect(await saveWeeklyReview("2026-11-09", 0, draft())).toEqual({ ok: false, message: "This week can be reviewed from its Friday." });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "23514", message: 'new row violates check constraint "x"' } });
    const res = await saveWeeklyReview("2026-11-09", 0, draft());
    expect(res.ok === false && res.message).not.toMatch(/constraint/);
  });
});
