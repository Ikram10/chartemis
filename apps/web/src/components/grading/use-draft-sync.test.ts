import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAB_SOURCE } from "../../lab/grading-lab";
import { createGrading } from "@/lib/grading/engine";

const actions = vi.hoisted(() => ({
  saveGradingDraft: vi.fn(),
  deleteGradingDraft: vi.fn(),
  draftStatus: vi.fn(),
}));
vi.mock("@/lib/grading/draft-actions", () => actions);

import { RETRY_LIMIT, retryDelay, startDraftSync } from "./use-draft-sync";

const SLUG = "19-nov";
const AGAIN = { ok: false, message: "Your draft couldn't be kept on the server just now.", retry: true };

let onLine = true;
const listeners = new Map<string, () => void>();
const storage = new Map<string, string>();

beforeEach(() => {
  vi.useFakeTimers();
  onLine = true;
  listeners.clear();
  storage.clear();
  vi.stubGlobal("navigator", { get onLine() { return onLine; } });
  vi.stubGlobal("window", {
    addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name),
  });
  vi.stubGlobal("document", {
    visibilityState: "visible",
    addEventListener: (name: string, fn: () => void) => listeners.set(name, fn),
    removeEventListener: (name: string) => listeners.delete(name),
  });
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  for (const f of Object.values(actions)) f.mockReset();
  actions.deleteGradingDraft.mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A store with this page's trades, synced; returns it with its cleanup. */
async function synced(stored?: Parameters<typeof startDraftSync>[2]) {
  const g = createGrading(LAB_SOURCE);
  const stop = startDraftSync(g, {}, stored);
  await vi.advanceTimersByTimeAsync(0);
  return { g, stop };
}
const edit = (g: ReturnType<typeof createGrading>, stars: number) => g.getState().change(SLUG, (d) => ({ ...d, executionStars: stars }));

describe("retrying a failed draft push (#200 review)", () => {
  it("waits 2 s, doubling, at most a minute", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(retryDelay)).toEqual([2_000, 4_000, 8_000, 16_000, 32_000, 60_000, 60_000]);
  });

  it("retries a push that failed while online, with backoff, then stops after the limit", async () => {
    actions.saveGradingDraft.mockResolvedValue(AGAIN);
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(1_200);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
    for (let attempt = 1; attempt <= RETRY_LIMIT; attempt++) {
      await vi.advanceTimersByTimeAsync(retryDelay(attempt) - 1);
      expect(actions.saveGradingDraft).toHaveBeenCalledTimes(attempt);
      await vi.advanceTimersByTimeAsync(1);
      expect(actions.saveGradingDraft).toHaveBeenCalledTimes(attempt + 1);
    }
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(RETRY_LIMIT + 1);
    // Back to the tab: the count starts again.
    listeners.get("visibilitychange")!();
    await vi.advanceTimersByTimeAsync(1_200);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(RETRY_LIMIT + 2);
    stop();
  });

  it("treats a thrown request (network gone mid-flight) like a passing failure", async () => {
    actions.saveGradingDraft.mockRejectedValueOnce(new Error("fetch failed")).mockResolvedValue({ ok: true, rev: 4 });
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(1_200 + 2_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(2);
    expect(g.getState().draftRevs[SLUG]).toBe(4);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does not retry a refusal; the next edit sends again", async () => {
    actions.saveGradingDraft.mockResolvedValue({ ok: false, message: "This draft is too long to keep on the server." });
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
    edit(g, 4);
    await vi.advanceTimersByTimeAsync(1_200);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(2);
    stop();
  });

  it("leaves an offline failure to the online listener, which starts the count again", async () => {
    actions.saveGradingDraft.mockImplementation(async () => {
      onLine = false;
      return null;
    });
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
    onLine = true;
    actions.saveGradingDraft.mockReset().mockResolvedValue({ ok: true, rev: 2 });
    listeners.get("online")!();
    await vi.advanceTimersByTimeAsync(1_200);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
    expect(g.getState().draftRevs[SLUG]).toBe(2);
    stop();
  });

  it("restarts the count after a new edit during backoff, and sends the newest draft", async () => {
    actions.saveGradingDraft.mockResolvedValueOnce(AGAIN).mockResolvedValueOnce(AGAIN).mockResolvedValue({ ok: true, rev: 9 });
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(1_200 + 2_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(2);
    edit(g, 5);
    await vi.advanceTimersByTimeAsync(1_200);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(3);
    expect(actions.saveGradingDraft.mock.calls[2]![2]).toMatchObject({ executionStars: 5 });
    expect(g.getState().draftRevs[SLUG]).toBe(9);
    stop();
  });

  it("never lets a stale in-flight failure replace the timer of a newer edit, nor charge its budget", async () => {
    let fail!: (v: unknown) => void;
    actions.saveGradingDraft.mockImplementationOnce(() => new Promise((r) => { fail = r; })).mockResolvedValue({ ok: true, rev: 8 });
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(1_200);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
    edit(g, 5); // a newer edit while the first push is in flight: its push is due 1.2 s later
    await vi.advanceTimersByTimeAsync(500);
    fail(AGAIN); // the old push fails now
    await vi.advanceTimersByTimeAsync(700);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(2);
    expect(actions.saveGradingDraft.mock.calls[1]![2]).toMatchObject({ executionStars: 5 });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(2);
    stop();
  });

  it("a push answered after another tab's copy was taken in sets no rev on that copy", async () => {
    let answer!: (v: unknown) => void;
    actions.saveGradingDraft.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(1_200);
    const theirs = { ...g.getState().drafts[SLUG]!, executionStars: 5 };
    g.setState({ drafts: { [SLUG]: theirs }, draftRevs: { [SLUG]: 2 }, adopted: { [SLUG]: 1 } });
    answer({ ok: true, rev: 8 });
    await vi.advanceTimersByTimeAsync(0);
    expect(g.getState().draftRevs[SLUG]).toBe(2);
    expect(g.getState().drafts[SLUG]).toBe(theirs);
    stop();
  });

  describe("a discard from a stale tab (#205 review)", () => {
    const KEY = "chartemis-grade-drafts:test";
    const src = { ...LAB_SOURCE, trades: { [SLUG]: LAB_SOURCE.trades[SLUG]! }, queue: [SLUG] };
    const start = async () => {
      // Both tabs start from the server's draft at rev 5, already in this browser.
      const base = { ...createGrading(src).getState().draft(SLUG), executionStars: 2 };
      storage.set(KEY, JSON.stringify({ version: 1, state: { drafts: { [SLUG]: base }, draftRevs: { [SLUG]: 5 } } }));
      const server = { [SLUG]: { body: base, rev: 5 } };
      const a = createGrading(src, { persistKey: KEY });
      const stop = startDraftSync(a, server);
      await vi.advanceTimersByTimeAsync(0);
      return { a, stop, server };
    };

    it("never deletes the server draft when another tab stored a newer edit, and reload keeps that edit", async () => {
      const { a, stop, server } = await start();
      const b = createGrading(src, { persistKey: KEY });
      await b.persist!.rehydrate();
      b.getState().change(SLUG, (d) => ({ ...d, executionStars: 5 })); // B edits; A hears nothing yet
      a.getState().discard(SLUG); // A discards its stale copy
      await vi.advanceTimersByTimeAsync(5_000);
      expect(actions.deleteGradingDraft).not.toHaveBeenCalled();
      expect(a.getState().conflicts[SLUG]).toMatchObject({ local: true, theirs: { executionStars: 5 } });
      // Reload: the server still holds rev 5, so B's unsent edit on rev 5 is kept.
      const reload = createGrading(src, { persistKey: KEY });
      await reload.persist!.rehydrate();
      reload.getState().syncFromServer(server);
      expect(reload.getState().drafts[SLUG]?.executionStars).toBe(5);
      expect(reload.getState().conflicts).toEqual({});
      stop();
    });

    it("'Keep this one' then lets the discard stand, on the server too", async () => {
      const { a, stop } = await start();
      const b = createGrading(src, { persistKey: KEY });
      await b.persist!.rehydrate();
      b.getState().change(SLUG, (d) => ({ ...d, executionStars: 5 }));
      a.getState().discard(SLUG);
      await vi.advanceTimersByTimeAsync(0);
      a.getState().keepMine(SLUG);
      await vi.advanceTimersByTimeAsync(0);
      expect(actions.deleteGradingDraft).toHaveBeenCalledTimes(1);
      expect(actions.deleteGradingDraft).toHaveBeenCalledWith(SLUG, 5);
      expect(JSON.parse(storage.get(KEY)!).state.drafts[SLUG]).toBeUndefined();
      stop();
    });

    it("a push that lands after the refused discard sends no delete; reload keeps B's edit; Keep this one then ends it on that rev", async () => {
      let answer!: (v: unknown) => void;
      actions.saveGradingDraft.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
      const { a, stop } = await start();
      a.getState().change(SLUG, (d) => ({ ...d, executionStars: 3 }));
      await vi.advanceTimersByTimeAsync(1_200); // A's push is in flight
      expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
      const b = createGrading(src, { persistKey: KEY });
      await b.persist!.rehydrate();
      b.getState().change(SLUG, (d) => ({ ...d, executionStars: 5 })); // B stores a newer edit
      a.getState().discard(SLUG); // A discards its stale copy: refused
      await vi.advanceTimersByTimeAsync(0);
      expect(a.getState().conflicts[SLUG]).toMatchObject({ local: true });
      const sentBody = actions.saveGradingDraft.mock.calls[0]![2];
      answer({ ok: true, rev: 6 }); // A's push lands
      await vi.advanceTimersByTimeAsync(5_000);
      expect(actions.deleteGradingDraft).not.toHaveBeenCalled();
      // Reload against the server (A's pushed body at rev 6): B's edit is kept, and the choice offered.
      const reload = createGrading(src, { persistKey: KEY });
      await reload.persist!.rehydrate();
      reload.getState().syncFromServer({ [SLUG]: { body: sentBody, rev: 6 } });
      expect(reload.getState().drafts[SLUG]?.executionStars).toBe(5);
      // In A, "Keep this one" (the discard) ends the server draft on the rev A's push got back.
      a.getState().keepMine(SLUG);
      await vi.advanceTimersByTimeAsync(0);
      expect(actions.deleteGradingDraft).toHaveBeenCalledTimes(1);
      expect(actions.deleteGradingDraft).toHaveBeenCalledWith(SLUG, 6);
      stop();
    });

    it("'Use the other tab's' sends that draft, since it may never have reached the server", async () => {
      actions.saveGradingDraft.mockResolvedValue({ ok: true, rev: 6 });
      const { a, stop } = await start();
      const b = createGrading(src, { persistKey: KEY });
      await b.persist!.rehydrate();
      b.getState().change(SLUG, (d) => ({ ...d, executionStars: 5 })); // B edits, then closes before pushing
      a.getState().change(SLUG, (d) => ({ ...d, executionStars: 1 })); // A's stale edit: refused
      await vi.advanceTimersByTimeAsync(0);
      expect(a.getState().conflicts[SLUG]).toMatchObject({ local: true });
      a.getState().useTheirs(SLUG);
      await vi.advanceTimersByTimeAsync(1_200);
      expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
      expect(actions.saveGradingDraft.mock.calls[0]![1]).toBe(5);
      expect(actions.saveGradingDraft.mock.calls[0]![2]).toMatchObject({ executionStars: 5 });
      stop();
    });

    it.each(["edit", "discard"] as const)("a server conflict landing while a local one is open (after a stale %s) never puts A's copy over B's unsent draft", async (action) => {
      let answer!: (v: unknown) => void;
      actions.saveGradingDraft.mockImplementationOnce(() => new Promise((r) => { answer = r; }));
      const { a, stop } = await start();
      a.getState().change(SLUG, (d) => ({ ...d, executionStars: 3 }));
      await vi.advanceTimersByTimeAsync(1_200); // A's push is in flight
      const b = createGrading(src, { persistKey: KEY });
      await b.persist!.rehydrate();
      b.getState().change(SLUG, (d) => ({ ...d, executionStars: 5 })); // B's unsent edit
      if (action === "edit") a.getState().change(SLUG, (d) => ({ ...d, emotion: "Calm" as const }));
      else a.getState().discard(SLUG);
      await vi.advanceTimersByTimeAsync(0);
      expect(a.getState().conflicts[SLUG]).toMatchObject({ local: true });
      // B had moved the server on: A's old push comes back as a server conflict.
      const serverBody = { ...b.getState().drafts[SLUG]!, executionStars: 4 };
      answer({ ok: false, message: "Changed elsewhere", conflict: { theirs: serverBody, rev: 7 } });
      await vi.advanceTimersByTimeAsync(5_000);
      expect(a.getState().conflicts[SLUG]).toMatchObject({ local: true, theirs: { executionStars: 5 } });
      expect(actions.deleteGradingDraft).not.toHaveBeenCalled();
      const reload = createGrading(src, { persistKey: KEY });
      await reload.persist!.rehydrate();
      expect(reload.getState().drafts[SLUG]?.executionStars).toBe(5);
      // A later load's server check doesn't close the local conflict either.
      a.getState().syncFromServer({ [SLUG]: { body: serverBody, rev: 7 } });
      expect(a.getState().conflicts[SLUG]).toMatchObject({ local: true });
      await vi.advanceTimersByTimeAsync(0);
      expect((await (async () => { const r = createGrading(src, { persistKey: KEY }); await r.persist!.rehydrate(); return r; })()).getState().drafts[SLUG]?.executionStars).toBe(5);
      stop();
    });

    it("an ordinary discard still deletes the server draft once", async () => {
      const { a, stop } = await start();
      a.getState().discard(SLUG);
      await vi.advanceTimersByTimeAsync(0);
      expect(actions.deleteGradingDraft).toHaveBeenCalledTimes(1);
      expect(actions.deleteGradingDraft).toHaveBeenCalledWith(SLUG, 5);
      stop();
    });
  });

  it("stops retrying once the page is left", async () => {
    actions.saveGradingDraft.mockResolvedValue(AGAIN);
    const { g, stop } = await synced();
    edit(g, 3);
    await vi.advanceTimersByTimeAsync(1_200);
    stop();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(actions.saveGradingDraft).toHaveBeenCalledTimes(1);
  });
});

describe("pruning drafts settled on another device (#200 review)", () => {
  const KEY = "chartemis-grade-drafts:test";
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const draft = { modelId: null, discretionary: false, results: {}, reasons: {}, tagIds: [], emotion: null, executionStars: 2, stopText: "" };
  const seed = (revs: Record<string, number | undefined>) =>
    storage.set(KEY, JSON.stringify({
      version: 1,
      state: {
        drafts: Object.fromEntries(Object.keys(revs).map((s) => [s, draft])),
        draftRevs: Object.fromEntries(Object.entries(revs).filter(([, r]) => r !== undefined)),
      },
    }));
  const left = () => Object.keys(JSON.parse(storage.get(KEY)!).state.drafts).sort();

  it("drops only carried drafts the server settled, keeping unsent and still-held ones", async () => {
    // 1: synced, then saved elsewhere (no server draft). 2: synced, still on the server. 3: never sent.
    // 4: trade gone. 5: lab slug, never checked.
    seed({ [id(1)]: 3, [id(2)]: 5, [id(3)]: undefined, [id(4)]: 0, "12-oct": 1 });
    actions.draftStatus.mockResolvedValue({ open: [id(1), id(2), id(3)], kept: [], drafted: [id(2)] });
    const { stop } = await synced({ key: KEY, trades: LAB_SOURCE.trades });
    await vi.advanceTimersByTimeAsync(0);
    expect(actions.draftStatus).toHaveBeenCalledWith([id(1), id(2), id(3), id(4)]);
    expect(left()).toEqual([id(2), id(3), "12-oct"].sort());
    stop();
  });

  it("keeps a draft another tab synced while the status was being read", async () => {
    // Synced at rev 3; while the (stale) status reads "no server draft", another tab syncs it at rev 6.
    seed({ [id(1)]: 3 });
    actions.draftStatus.mockImplementation(async () => {
      seed({ [id(1)]: 6 });
      return { open: [id(1)], kept: [], drafted: [] };
    });
    const { stop } = await synced({ key: KEY, trades: LAB_SOURCE.trades });
    await vi.advanceTimersByTimeAsync(0);
    expect(left()).toEqual([id(1)]);
    stop();
  });

  it("keeps a draft another tab edited (same rev) while the status was being read", async () => {
    seed({ [id(1)]: 3 });
    actions.draftStatus.mockImplementation(async () => {
      const stored = JSON.parse(storage.get(KEY)!);
      stored.state.drafts[id(1)] = { ...draft, executionStars: 5 };
      storage.set(KEY, JSON.stringify(stored));
      return { open: [id(1)], kept: [], drafted: [] };
    });
    const { stop } = await synced({ key: KEY, trades: LAB_SOURCE.trades });
    await vi.advanceTimersByTimeAsync(0);
    expect(left()).toEqual([id(1)]);
    stop();
  });

  it("keeps a removed or backtest trade's draft, even synced with no server copy", async () => {
    seed({ [id(1)]: 3 });
    actions.draftStatus.mockResolvedValue({ open: [], kept: [id(1)], drafted: [] });
    const { stop } = await synced({ key: KEY, trades: LAB_SOURCE.trades });
    await vi.advanceTimersByTimeAsync(0);
    expect(left()).toEqual([id(1)]);
    stop();
  });

  it("prunes nothing when the status couldn't be read", async () => {
    seed({ [id(1)]: 3, [id(4)]: 0 });
    actions.draftStatus.mockResolvedValue(null);
    const { stop } = await synced({ key: KEY, trades: LAB_SOURCE.trades });
    await vi.advanceTimersByTimeAsync(0);
    expect(left()).toEqual([id(1), id(4)]);
    stop();
  });

  it("never checks this page's own trades (reconcile handles them)", async () => {
    seed({ [SLUG]: 3 });
    const { stop } = await synced({ key: KEY, trades: LAB_SOURCE.trades });
    await vi.advanceTimersByTimeAsync(0);
    expect(actions.draftStatus).not.toHaveBeenCalled();
    stop();
  });
});
