import { beforeEach, describe, expect, it, vi } from "vitest";

const requireUser = vi.fn();
const asked: string[] = [];
let notes: { trade_id: string; title: string; search_text: string }[] = [];
let failing = false;
const loadDataset = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth/user", () => ({ requireUser: (...a: unknown[]) => requireUser(...a) }));
vi.mock("@/lib/analytics/dataset", () => ({ loadDataset: (...a: unknown[]) => loadDataset(...a) }));
vi.mock("@/lib/insights/live", () => ({ loadInsights: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: () => {
      const q = {
        select: () => q,
        not: () => q,
        is: () => q,
        ilike: (_column: string, pattern: string) => {
          asked.push(pattern);
          return q;
        },
        order: () => q,
        range: async () => (failing ? { data: null, error: { code: "57014" } } : { data: notes, error: null }),
      };
      return q;
    },
  }),
}));

const { searchTradeNotes } = await import("./note-search");
const { tradeInsights } = await import("@/lib/insights/actions");

beforeEach(() => {
  asked.length = 0;
  notes = [];
  failing = false;
  loadDataset.mockReset();
  requireUser.mockReset().mockResolvedValue({ id: "u" });
});

describe("searchTradeNotes", () => {
  it("a signed-out caller never reads", async () => {
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(searchTradeNotes(["fomo"])).rejects.toThrow("NEXT_REDIRECT");
    expect(asked).toEqual([]);
  });

  it("says it couldn't look rather than leaving words out", async () => {
    for (const bad of [undefined, "fomo", [1], [""], ["x".repeat(201)], Array.from({ length: 21 }, (_, i) => `w${i}`)]) expect(await searchTradeNotes(bad)).toBeNull();
    expect(asked).toEqual([]);
  });

  it("takes wildcard characters as typed", async () => {
    notes = [
      { trade_id: "a", title: "", search_text: "Waited for the 5* setup" },
      { trade_id: "b", title: "", search_text: "Waited for the 50 setup" },
    ];
    expect(await searchTradeNotes(["5*"])).toEqual({ "5*": ["a"] });
    expect(asked).toEqual(["%5_%", "%5_%"]);
    asked.length = 0;
    await searchTradeNotes(["50%_"]);
    expect(asked[0]).toBe("%50\\%\\_%");
  });

  it("is null when the notes can't be read", async () => {
    failing = true;
    expect(await searchTradeNotes(["fomo"])).toBeNull();
  });
});

describe("tradeInsights", () => {
  it("reads nothing for a signed-out caller or a bad id", async () => {
    expect(await tradeInsights("nope")).toBeNull();
    requireUser.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(tradeInsights("11111111-1111-4111-8111-111111111111")).rejects.toThrow("NEXT_REDIRECT");
    expect(loadDataset).not.toHaveBeenCalled();
  });
});
