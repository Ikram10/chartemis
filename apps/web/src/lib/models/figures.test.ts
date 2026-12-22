import { beforeEach, describe, expect, it, vi } from "vitest";

const loadTradeHistory = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("react", async (original) => ({ ...(await original<object>()), cache: (f: unknown) => f }));
vi.mock("next/navigation", () => ({ unstable_rethrow: () => undefined }));
vi.mock("@/lib/accounts/data", () => ({ loadSelection: async () => ({ selection: { accounts: [{ id: "a" }] } }) }));
vi.mock("@/lib/grading/data-flag", () => ({ excursionBreaks: async () => new Set() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/lib/trades/history-read", () => ({ loadTradeHistory: () => loadTradeHistory() }));
vi.mock("@/lib/trades/ledger", () => ({ readAll: async () => [] }));

const { loadModelFigures } = await import("./figures");

const trade = (id: string, r: number, result: string, grade: Record<string, unknown> = {}) => ({
  id, account_id: "a", symbol: "EURUSD", direction: "long", model_id: "m", discretionary: false, r, result: r > 0 ? "win" : "loss", pips: 0, r_status: "ok",
  opened_at: `2026-03-0${id}T09:00:00Z`, closed_at: `2026-03-0${id}T10:00:00Z`,
  grade: {
    schema: 1, discretionary: false, snapshot_model_id: "m", verdict: "ok", a_plus: false, r, graded_at: "2026-03-09T09:00:00Z", score: { passed: 1, total: 1 },
    groups: [{ id: "g", title: "Bias", graded: true, rules: [{ id: "r", text: "Trend", kind: "check", result }] }], ...grade,
  },
});
const figures = async (...trades: unknown[]) => {
  loadTradeHistory.mockResolvedValue({ more: false, trades });
  return (await loadModelFigures("UTC")).m!;
};

beforeEach(() => loadTradeHistory.mockReset());

/** One kept at +1R, one missed at −1R: 50% Discipline, and the miss cost 2R (−1 − 1, once). */
const expectBoth = (m: Awaited<ReturnType<typeof figures>>) => {
  expect(m.discipline).toEqual({ score: 50, graded: 2 });
  expect(m.rules).toMatchObject([["r", { kept: 1, missed: 1, costR: -2 }]]);
};

describe("a damaged grade on Models", () => {
  it("counts in full when only a title, a wording or a kind is missing", async () => {
    expectBoth(await figures(trade("1", 1, "met"), trade("2", -1, "missed")));
    for (const [title, text, kind] of [[null, "Trend", "check"], ["Bias", null, "check"], ["Bias", "Trend", null]])
      expectBoth(await figures(trade("1", 1, "met"), trade("2", -1, "missed", { groups: [{ id: "g", title, graded: true, rules: [{ id: "r", text, kind, result: "missed" }] }] })));
  });

  it("counts without its score, but isn't listed with one", async () => {
    const m = await figures(trade("1", 1, "met"), trade("2", -1, "missed", { score: { passed: null, total: null } }));
    expectBoth(m);
    expect(m.trades.map((t) => t.key)).toEqual(["1"]);
  });

  it("counts for Discipline, never for a cost, when its R can't be read", async () => {
    const m = await figures(trade("1", 1, "met"), trade("2", -1, "missed", { r: "x" }));
    expect(m.discipline.score).toBe(50);
    expect(m.rules).toMatchObject([["r", { kept: 1, missed: 0, costR: null }]]);
  });

  it("never reads a result it can't make out as kept", async () => {
    const m = await figures(trade("1", 1, "met"), trade("2", -1, "missed", { groups: [{ id: "g", title: "Bias", graded: true, rules: [{ id: "r", text: "Trend", kind: "check", result: null }] }] }));
    expect(m.sections).toEqual({ g: { passed: 1, decided: 1 } });
  });
});
