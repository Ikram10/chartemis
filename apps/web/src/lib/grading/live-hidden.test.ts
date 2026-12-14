import type { ReviewPayload } from "@chartemis/core";
import { afterEach, expect, it, vi } from "vitest";
import { LAB_SOURCE, SCOPED_LAB_SOURCE } from "../../lab/grading-lab";
import { saveReview } from "./actions";
import { createGrading, type GradingSource } from "./engine";

const rpc = vi.fn<(name: string, args: { p: ReviewPayload }) => Promise<{ data: number; error: null }>>().mockResolvedValue({ data: 2, error: null });
const load = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/user", () => ({ requireUser: async () => ({ id: "trader" }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));
vi.mock("./data", () => ({ loadGradingData: (id: string) => load(id) }));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const id = "00000000-0000-4000-8000-000000000001";
const modelId = "00000000-0000-4000-8000-000000000002";

// Give the sample model live UUIDs so the real action validates and rebuilds the snapshot.
function source(slug: string, scoped: boolean): GradingSource {
  const sample = (scoped ? SCOPED_LAB_SOURCE : LAB_SOURCE).models.find((m) => m.id === "slq")!;
  const groups = sample.groups.map((g) => ({
    ...g,
    id: crypto.randomUUID(),
    rules: g.rules.map((r) => ({ ...r, id: crypto.randomUUID(), mistakeTagId: null })),
  }));
  return {
    ...LAB_SOURCE,
    queue: [id],
    trades: { [id]: { ...LAB_SOURCE.trades[slug]!, slug: id, rev: 1, loggedModelId: modelId } },
    models: [{ ...sample, id: modelId, groups }],
    library: [],
  };
}

for (const [slug, scope] of [["19-nov", null], ["19-nov", "winner"], ["9-nov", "loser"], ["11-nov", "breakeven"]] as const) {
  it(`live save rebuilds the same canonical snapshot for hidden and visible grading (${scope ?? "standard"})`, async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 14) });
    const src = source(slug, !!scope);
    load.mockResolvedValue(src);
    for (const initialHideResults of [true, false]) {
      const store = createGrading(src, { initialHideResults });
      const state = store.getState();
      state.change(id, (d) => ({ ...d, modelId, executionStars: 4 }));
      state.markAllMet(id);
      if (scope && initialHideResults) {
        // A phase-one draft is incomplete even if a client attempts to send it directly.
        expect((await saveReview(id, 1, { ...state.draft(id), seconds: 10 })).ok).toBe(false);
        expect(rpc).not.toHaveBeenCalled();
        state.reveal(id);
        state.markAllMet(id);
      }
      const prepared = state.prepare(id, Date.now());
      expect(prepared.problems).toEqual([]);
      expect(await saveReview(id, 1, { ...prepared.draft, seconds: 10 })).toEqual({ ok: true, rev: 2 });
      expect(rpc).toHaveBeenLastCalledWith("save_review", { p: expect.objectContaining({ snapshot: prepared.grade!.snapshot, executionStars: 4 }), p_rev: 1 });
    }
    const [hidden, visible] = rpc.mock.calls.map(([, args]) => args.p.snapshot!);
    expect(hidden).toEqual(visible);
    if (scope) {
      const scoped = hidden!.groups.flatMap((g) => g.rules).filter((r) => r.appliesTo !== "always");
      expect(scoped).toHaveLength(3);
      for (const r of scoped) expect(r.result).toBe(r.appliesTo === scope ? "met" : "na");
    }
  });
}
