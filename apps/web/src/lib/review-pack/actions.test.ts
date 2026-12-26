import { beforeEach, describe, expect, it, vi } from "vitest";
import { recapRange } from "@/lib/reports/recaps";
import { gradedTrades, TEMPLATE_OF_FIXTURE } from "@/lab/next-models-data";

const requireUser = vi.fn();
const loadDataset = vi.fn();
const loadReviews = vi.fn();
const notes = vi.fn();
let privacy = "0";
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: privacy }) }) }));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/analytics/dataset", () => ({ JOURNAL_SCOPE: { kind: "journal" }, loadDataset: (...a: unknown[]) => loadDataset(...a) }));
vi.mock("@/lib/grading/reviews", () => ({ loadReviews: (...a: unknown[]) => loadReviews(...a) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ from: (table: string) => ({ select: (cols: string) => ({ in: (_c: string, ids: string[]) => ({ is: () => notes(table, cols, ids) }) }) }) }),
}));

const { periodPack } = await import("./actions");

const trade = (id: string, day: string, patch: Record<string, unknown> = {}) => ({
  id, day, symbol: "EUR/USD", direction: "short", r: 1.5, discretionary: false, model: "m1", window: "8-9am", session: "london", closedAt: new Date(`${day}T10:00:00Z`), ...patch,
});
const review = { snapshot: null, verdict: "discretionary", aPlus: false, tags: [{ id: "t", value: "fomo entry", category: "Mistakes", description: null }], emotion: "Calm", executionStars: 4, discretionary: true };

beforeEach(() => {
  privacy = "0";
  requireUser.mockReset();
  loadDataset.mockReset().mockResolvedValue({ trades: [trade("a", "2026-11-06"), trade("b", "2026-11-09"), trade("c", "2026-11-13"), trade("d", "2026-11-14")], sources: { models: [{ id: "m1", name: "SLQ" }] } });
  loadReviews.mockReset().mockResolvedValue(new Map([["b", review]]));
  notes.mockReset().mockResolvedValue({ data: [{ trade_id: "c", search_text: "My own words" }], error: null });
});

describe("periodPack", () => {
  it("reads the week's trades on the review's own accounts, with grades and notes", async () => {
    const pack = await periodPack("week", "2026-11-09");
    expect(requireUser).toHaveBeenCalledWith("/review");
    expect(loadDataset).toHaveBeenCalledWith("/review", { kind: "journal" });
    expect(loadReviews).toHaveBeenCalledWith(["b", "c"]);
    expect(pack!.trades.map((t) => t.title)).toEqual(["9 Nov · EUR/USD short · SLQ", "13 Nov · EUR/USD short · SLQ"]);
    expect(pack!.trades[0]).toMatchObject({ r: 1.5, note: null, discretionary: true, grade: { verdict: "Discretionary", emotion: "Calm", stars: 4, tags: [{ category: "Mistakes", value: "fomo entry" }] } });
    expect(pack!.trades[1]).toMatchObject({ grade: null, note: "My own words" });
    expect(pack!.notesRead).toBe(true);
  });

  it("says when each trade was, with its window and its session", async () => {
    loadDataset.mockResolvedValue({ trades: [trade("a", "2026-11-09"), trade("b", "2026-11-09", { window: null }), trade("c", "2026-11-09", { session: null }), trade("d", "2026-11-09", { window: null, session: null })], sources: { models: [] } });
    const pack = await periodPack("week", "2026-11-09");
    expect(pack!.trades.map((t) => t.context)).toEqual(["8–9am · London", "London", "8–9am", null]);
  });

  it("reads a recap's whole month on the accounts selected in the header", async () => {
    const pack = await periodPack("recap", "monthly-2026-11-01");
    expect(loadDataset).toHaveBeenCalledWith("/reports/recaps");
    expect(pack!.trades).toHaveLength(4);
  });

  it("never reads the notes in privacy mode", async () => {
    privacy = "1";
    const pack = await periodPack("week", "2026-11-09");
    expect(notes).not.toHaveBeenCalled();
    expect(JSON.stringify(pack)).not.toContain("My own words");
    expect(pack!.hidden).toBe(true);
  });

  it("holds your words back when this tab is private, whatever the other tabs say", async () => {
    const snapshot = gradedTrades(TEMPLATE_OF_FIXTURE.SLQ).find((g) => Object.values(g.snapshot.groups).length)!.snapshot;
    const groups = snapshot.groups.map((g) => ({ ...g, rules: g.rules.map((r) => ({ ...r, result: "missed" as const, reason: "Typed reason" })) }));
    loadReviews.mockResolvedValue(new Map([["b", { ...review, snapshot: { ...snapshot, groups } }]]));
    expect(JSON.stringify(await periodPack("week", "2026-11-09", false))).toContain("Typed reason");
    notes.mockClear();
    const pack = await periodPack("week", "2026-11-09", true);
    expect(notes).not.toHaveBeenCalled();
    expect(pack!.hidden).toBe(true);
    expect(JSON.stringify(pack)).not.toContain("Typed reason");
  });

  it("keeps the figures and says so when the notes can't be read", async () => {
    notes.mockResolvedValue({ data: null, error: { message: "no" } });
    const pack = await periodPack("week", "2026-11-09");
    expect(pack!.notesRead).toBe(false);
    expect(pack!.trades).toHaveLength(2);
  });

  it("gives nothing rather than part of it when the trades or grades can't be read", async () => {
    loadReviews.mockRejectedValue(new Error("no"));
    expect(await periodPack("week", "2026-11-09")).toBeNull();
    loadDataset.mockRejectedValue(new Error("no"));
    expect(await periodPack("week", "2026-11-09")).toBeNull();
  });

  it("refuses a signed-out request and unreadable input before any read", async () => {
    for (const [kind, id] of [["week", "2026-11-10"], ["week", 3], ["recap", "monthly-nope"], ["recap", "weekly-2026-11-09"], ["other", "2026-11-09"]] as const) expect(await periodPack(kind, id)).toBeNull();
    requireUser.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));
    await expect(periodPack("week", "2026-11-09")).rejects.toThrow("NEXT_REDIRECT");
    expect(loadDataset).not.toHaveBeenCalled();
  });
});

describe("recapRange", () => {
  it("covers Monday to Friday, or the whole month", () => {
    expect(recapRange("weekly-2026-11-30")).toEqual({ kind: "weekly", from: "2026-11-30", to: "2026-12-04" });
    expect(recapRange("monthly-2026-12-01")).toMatchObject({ to: "2026-12-31" });
    expect(recapRange("monthly-2028-02-01")).toMatchObject({ to: "2028-02-29" });
    expect(recapRange("nope")).toBeNull();
  });
});
