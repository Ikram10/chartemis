import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONFLICT, CREATE_CONFLICT, SaveCoordinator, TRANSIENT, type ExistingNote, type SendResult } from "./save-coordinator";

/** A save the test resolves by hand, in the order it chooses. */
interface Call<D> {
  readonly id: string;
  readonly rev: number;
  readonly draft: D;
  resolve(r: SendResult): void;
  reject(e?: unknown): void;
}

function harness<D = string>(opts: { reconcile?: () => Promise<ExistingNote | null> } = {}) {
  const calls: Call<D>[] = [];
  let n = 0;
  const c = new SaveCoordinator({ delay: 800, newId: () => `id-${++n}` });
  const send = (ack: { id: string; rev: number }, draft: D) =>
    new Promise<SendResult>((resolve, reject) => calls.push({ id: ack.id, rev: ack.rev, draft, resolve, reject }));
  return { c, calls, cfg: { send, ...(opts.reconcile ? { reconcile: opts.reconcile } : {}) } };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

describe("SaveCoordinator: navigation scenarios (proposal §10.3)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("starts a fresh trade note after permanent deletion, but ignores a stale empty page", async () => {
    const reconcile = vi.fn(async (): Promise<ExistingNote | null> => ({ id: "old", rev: 4, trashed: false }));
    const { c, calls, cfg } = harness({ reconcile });
    c.open("trade:t", { id: "old", rev: 4 }, { ...cfg, snapshot: "old text" });
    c.open("trade:t", { id: null, rev: 0 }, cfg);
    await settle();
    expect(c.view("trade:t")?.saved).toBe("old text");
    reconcile.mockResolvedValue(null);
    c.open("trade:t", { id: null, rev: 0 }, cfg);
    await settle();
    expect(c.view("trade:t")).toMatchObject({ persisted: false, saved: null });
    c.edit("trade:t", "new text");
    c.flush("trade:t");
    expect(calls[0]).toMatchObject({ id: "id-1", rev: 0, draft: "new text" });
    calls[0]!.resolve({ ok: true, rev: 1 });
    await settle();
    c.hydrate("trade:t", { id: "old", rev: 4 }, "cached");
    expect(c.view("trade:t")).toMatchObject({ ack: { id: "id-1", rev: 1 }, saved: "new text" });
  });

  it("keeps edits after a deleted trade note conflicts and requires explicit retry to recreate", async () => {
    const { c, calls, cfg } = harness({ reconcile: async () => null });
    c.open("trade:t", { id: "old", rev: 4 }, cfg);
    c.edit("trade:t", "keep me");
    c.flush("trade:t");
    calls[0]!.resolve({ ok: false, conflict: true, message: "missing" });
    await settle();
    expect(c.view("trade:t")).toMatchObject({ phase: "retry", local: "keep me" });
    c.flush("trade:t");
    expect(calls).toHaveLength(1);
    c.retry("trade:t");
    expect(calls[1]).toMatchObject({ id: "id-1", rev: 0, draft: "keep me" });
  });

  it("Empty trash forgets deleted queues without clearing newer notes or drafts", () => {
    const { c, cfg } = harness();
    c.open("trade:t", { id: "trash", rev: 4 }, cfg);
    c.open("trade:u", { id: "replacement", rev: 1 }, cfg);
    c.open("note:n", { id: "n", rev: 3 }, cfg);
    c.edit("note:n", "still here");
    c.forgetDeleted(new Set(["trash", "previous", "n"]));
    expect(c.view("trade:t")).toBeNull();
    expect(c.view("trade:u")?.ack.id).toBe("replacement");
    expect(c.view("note:n")?.local).toBe("still here");
  });

  it("refreshes a trashed first-save conflict before a second Restore click", async () => {
    let rev = 2;
    const { c, calls, cfg } = harness({ reconcile: async () => ({ id: "old", rev, trashed: true }) });
    c.open("trade:t", { id: null, rev: 0 }, cfg);
    c.edit("trade:t", "mine");
    c.flush("trade:t");
    calls[0]!.resolve({ ok: false, message: "duplicate" });
    await settle();
    rev = 4;
    const attempts: number[] = [];
    const run = async (row: { rev: number }) => {
      attempts.push(row.rev);
      return { ok: false as const, conflict: true, message: "changed" };
    };
    await c.restore("trade:t", run);
    expect(attempts).toEqual([2]);
    await c.restore("trade:t", run);
    expect(attempts).toEqual([2, 4]);
    expect(c.view("trade:t")?.local).toBe("mine");
  });

  it("A: an edit within the delay is sent when its editor goes away, not dropped", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 3 }, cfg);
    const detach = c.attach("note:a");
    c.edit("note:a", "hello");
    await vi.advanceTimersByTimeAsync(300);
    expect(calls).toHaveLength(0);
    detach(); // the trader opens another note
    await settle();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ id: "a", rev: 3, draft: "hello" });
    calls[0]!.resolve({ ok: true, rev: 4 });
    await settle();
    expect(c.view("note:a")).toMatchObject({ phase: "saved", ack: { id: "a", rev: 4 }, outstanding: false });
  });

  it("B: a save in flight when the trader leaves completes and is acknowledged", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    const detach = c.attach("note:a");
    c.edit("note:a", "x");
    c.flush("note:a");
    await settle();
    detach();
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect(c.view("note:a")).toMatchObject({ phase: "saved", ack: { rev: 2 }, mounted: 0 });
  });

  it("C: a failure after leaving keeps the newest text, tells the trader, and retries on the same rev", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 5 }, cfg);
    const detach = c.attach("note:a");
    c.edit("note:a", "draft 1");
    c.flush("note:a");
    await settle();
    detach();
    calls[0]!.reject(new Error("offline"));
    await settle();
    const v = c.view<string>("note:a")!;
    expect(v).toMatchObject({ phase: "retry", message: TRANSIENT, local: "draft 1", outstanding: true, mounted: 0 });
    expect(c.attention().map((a) => a.key)).toEqual(["note:a"]);
    expect(c.hasOutstanding()).toBe(true);
    c.retry("note:a");
    await settle();
    expect(calls[1]).toMatchObject({ id: "a", rev: 5, draft: "draft 1" });
  });

  it("D: a conflict keeps the text, never overwrites, and refuses later saves until a choice", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 2 }, cfg);
    c.edit("note:a", "mine");
    c.flush("note:a");
    await settle();
    calls[0]!.resolve({ ok: false, message: "Changed elsewhere", conflict: true });
    await settle();
    expect(c.view("note:a")).toMatchObject({ phase: "conflict", message: CONFLICT, local: "mine" });
    c.edit("note:a", "mine, more");
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toHaveLength(1);
    expect(c.view("note:a")).toMatchObject({ local: "mine, more" });
    const fav = await c.mutate("note:a", async () => ({ ok: true, rev: 9 }));
    expect(fav.ok).toBe(false);
    c.hydrate("note:a", { id: "a", rev: 3 }, "theirs");
    c.retry("note:a");
    await settle();
    expect(calls).toHaveLength(1);
    expect(c.discard("note:a", { id: "a", rev: 2 }, "old")).toBe(false);
    expect(c.discard("note:a", { id: "a", rev: 3 }, "theirs")).toBe(true);
    expect(c.view("note:a")).toMatchObject({ ack: { rev: 3 }, saved: "theirs", local: null });
  });

  it("E: an edit during a save goes in the next save, in rev order, after the trader leaves", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    const detach = c.attach("note:a");
    c.edit("note:a", "one");
    c.flush("note:a");
    await settle();
    c.edit("note:a", "one two");
    detach();
    await settle();
    expect(calls).toHaveLength(1); // one request per note at a time
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect(calls[1]).toMatchObject({ rev: 2, draft: "one two" });
    calls[1]!.resolve({ ok: true, rev: 3 });
    await settle();
    expect(c.view("note:a")).toMatchObject({ phase: "saved", ack: { rev: 3 }, outstanding: false });
  });

  it("F: returning to the note shows the local text; a stale page load never replaces it", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 4 }, cfg);
    c.edit("note:a", "unsent");
    c.flush("note:a");
    await settle();
    calls[0]!.reject();
    await settle();
    // The page comes back with the rev it had: older than nothing, so it's ignored.
    const back = c.open<string>("note:a", { id: "a", rev: 4 }, cfg);
    expect(back).toMatchObject({ local: "unsent", phase: "retry", remote: 0 });
    c.hydrate("note:a", { id: "a", rev: 2 });
    expect(c.view("note:a")).toMatchObject({ ack: { rev: 4 }, local: "unsent" });
  });

  it("a newer server version is adopted only with nothing outstanding", async () => {
    const { c, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.hydrate("note:a", { id: "a", rev: 2 });
    expect(c.view("note:a")).toMatchObject({ ack: { rev: 2 }, remote: 1, phase: "idle" });
    c.edit("note:a", "typing");
    c.hydrate("note:a", { id: "a", rev: 3 });
    expect(c.view("note:a")).toMatchObject({ ack: { rev: 2 }, phase: "conflict", serverRev: 3, local: "typing" });
  });

  it("a reload arriving before our own save's answer is judged after it (no false conflict)", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.edit("note:a", "move");
    c.flush("note:a");
    await settle();
    c.hydrate("note:a", { id: "a", rev: 2 }); // the list refreshed with our own save
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect(c.view("note:a")).toMatchObject({ phase: "saved", ack: { rev: 2 }, remote: 0 });
  });

  it("Favorite and Trash wait behind an edit, use the rev it returned, and Trash drops a later edit", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.edit("note:a", "text");
    const seen: number[] = [];
    const fav = c.mutate("note:a", async (ack) => (seen.push(ack.rev), { ok: true, rev: ack.rev + 1 }));
    await settle();
    expect(calls).toHaveLength(1);
    calls[0]!.resolve({ ok: true, rev: 2 });
    expect((await fav).ok).toBe(true);
    expect(seen).toEqual([2]);
    const trash = c.mutate("note:a", async (ack) => ({ ok: true, rev: ack.rev + 1 }), { dropsDraft: true });
    c.edit("note:a", "typed after trash was asked for"); // waits behind the trash
    expect((await trash).ok).toBe(true);
    await settle();
    expect(c.view("note:a")).toMatchObject({ ack: { rev: 4 }, outstanding: false });
    expect(calls).toHaveLength(1);
  });

  it("two documents save independently", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.open("note:b", { id: "b", rev: 7 }, cfg);
    c.edit("note:a", "A");
    c.edit("note:b", "B");
    c.flushAll();
    await settle();
    expect(calls.map((x) => [x.id, x.rev])).toEqual([
      ["a", 1],
      ["b", 7],
    ]);
    calls[1]!.resolve({ ok: true, rev: 8 });
    calls[0]!.reject();
    await settle();
    expect(c.view("note:a")!.phase).toBe("retry");
    expect(c.view("note:b")!.phase).toBe("saved");
  });

  it("a journal day carries the rev each save returns into the next", async () => {
    const { c, calls, cfg } = harness();
    c.open("day:2026-12-21", { id: "2026-12-21", rev: 0 }, cfg);
    c.edit("day:2026-12-21", "plan 1");
    c.flush("day:2026-12-21");
    await settle();
    c.edit("day:2026-12-21", "plan 2");
    calls[0]!.resolve({ ok: true, rev: 1 });
    await settle();
    expect(calls[1]).toMatchObject({ rev: 1, draft: "plan 2" });
  });

  it("another signed-in user drops every queue and ignores the old answers", async () => {
    const { c, calls, cfg } = harness();
    c.setIdentity("user-1");
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.edit("note:a", "private");
    c.flush("note:a");
    await settle();
    c.setIdentity("user-2");
    expect(c.view("note:a")).toBeNull();
    expect(c.hasOutstanding()).toBe(false);
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect(c.view("note:a")).toBeNull();
    expect(c.attention()).toEqual([]);
  });

  it("a refusal waits for the next edit, then saves again", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.edit("note:a", "x".repeat(10));
    c.flush("note:a");
    await settle();
    calls[0]!.resolve({ ok: false, message: "Too long" });
    await settle();
    expect(c.view("note:a")).toMatchObject({ phase: "refused", message: "Too long", local: "xxxxxxxxxx" });
    c.edit("note:a", "short");
    await vi.advanceTimersByTimeAsync(800);
    expect(calls[1]).toMatchObject({ rev: 1, draft: "short" });
  });

  it("hides drafts and cancels sends until the verified owner returns", async () => {
    const { c, calls, cfg } = harness();
    c.setIdentity("A");
    c.open("a", { id: "a", rev: 2 }, cfg);
    c.edit("a", "private");
    c.lock();
    c.flushAll();
    c.retry("a");
    c.setIdentity("A");
    expect(c.locked).toBe(true);
    expect(c.hasOutstanding()).toBe(true);
    expect(c.attention()).toEqual([]);
    expect(c.view("a")).toBeNull();
    const action = vi.fn(async () => ({ ok: true as const, rev: 3 }));
    expect((await c.mutate("a", action)).ok).toBe(false);
    expect(action).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toHaveLength(0);
    expect(c.resumeVerified("A", c.lockVersion)).toBe(true);
    expect(c.view("a")).toMatchObject({ phase: "retry", local: "private" });
    c.retry("a");
    expect(calls[0]).toMatchObject({ draft: "private", rev: 2 });
  });

  it("rejects a same-user check completed after a second sign-out", () => {
    const { c, cfg } = harness();
    c.setIdentity("A");
    c.open("a", { id: "a", rev: 1 }, cfg);
    c.edit("a", "private");
    c.lock();
    const first = c.lockVersion;
    c.lock();
    expect(c.resumeVerified("A", first)).toBe(false);
    expect(c.locked).toBe(true);
    expect(c.view("a")).toBeNull();
    expect(c.resumeVerified("A", c.lockVersion)).toBe(true);
    expect(c.view("a")?.local).toBe("private");
  });

  it("drops a locked draft on a different verified owner, ignoring the first owner's late reply", async () => {
    const { c, calls, cfg } = harness();
    c.setIdentity("A");
    c.open("a", { id: "a", rev: 2 }, cfg);
    c.edit("a", "private");
    c.flush("a");
    c.lock();
    expect(c.resumeVerified("B", c.lockVersion)).toBe(false);
    calls[0]!.resolve({ ok: true, rev: 3 });
    await settle();
    expect(c.hasOutstanding()).toBe(false);
    expect(c.resumeVerified("A", c.lockVersion)).toBe(false);
    expect(c.view("a")).toBeNull();
  });

  it("does not drain the next edit or a queued menu action during a lock", async () => {
    const { c, calls, cfg } = harness();
    c.setIdentity("A");
    c.open("a", { id: "a", rev: 1 }, cfg);
    c.edit("a", "one");
    c.flush("a");
    c.edit("a", "two");
    const action = vi.fn(async () => ({ ok: true as const, rev: 3 }));
    const queued = c.mutate("a", action);
    c.lock();
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect((await queued).ok).toBe(false);
    expect(action).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
    c.resumeVerified("A", c.lockVersion);
    expect(c.view("a")).toMatchObject({ local: "two", ack: { rev: 2 }, phase: "retry" });
  });

  it.each(["Restore", "Delete"])("%s on a changed trashed row refreshes without replay or deadlock", async () => {
    const { c, cfg } = harness();
    c.open("a", { id: "a", rev: 5, trashed: true }, cfg);
    const seen: number[] = [];
    const run = async ({ rev }: { rev: number }) => {
      seen.push(rev);
      return rev === 5 ? { ok: false as const, conflict: true, message: "Changed" } : { ok: true as const, rev: 8 };
    };
    expect((await c.mutate("a", run)).ok).toBe(false);
    c.hydrate("a", { id: "a", rev: 7, trashed: true });
    expect(seen).toEqual([5]);
    expect((await c.mutate("a", run)).ok).toBe(true);
    expect(seen).toEqual([5, 7]);
  });

  it("discard drops the local text and takes the next load", async () => {
    const { c, calls, cfg } = harness();
    c.open("note:a", { id: "a", rev: 1 }, cfg);
    c.edit("note:a", "mine");
    c.flush("note:a");
    await settle();
    calls[0]!.resolve({ ok: false, message: "x", conflict: true });
    await settle();
    expect(c.discard("note:a", { id: "a", rev: 1 }, "old")).toBe(false);
    expect(c.view("note:a")).toMatchObject({ phase: "conflict", local: "mine" });
    c.hydrate("note:a", { id: "a", rev: 5 }, "saved");
    expect(c.discard("note:a", { id: "a", rev: 5 }, "saved")).toBe(true);
    expect(c.view("note:a")).toMatchObject({ phase: "idle", ack: { rev: 5 }, local: null, remote: 1 });
  });
});

describe("SaveCoordinator: first save of a trade note (proposal §10.4)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("allocates one id on the first edit and publishes it with the rev", async () => {
    const { c, calls, cfg } = harness();
    c.open("trade:t1", { id: null, rev: 0 }, cfg);
    expect(c.view("trade:t1")).toMatchObject({ persisted: false, ack: { id: null } });
    c.edit("trade:t1", "first");
    await vi.advanceTimersByTimeAsync(800);
    expect(calls[0]).toMatchObject({ id: "id-1", rev: 0 });
    expect(c.view("trade:t1")!.persisted).toBe(false);
    c.edit("trade:t1", "first, more"); // typed during creation
    calls[0]!.resolve({ ok: true, rev: 1 });
    await settle();
    expect(c.view("trade:t1")).toMatchObject({ persisted: true, ack: { id: "id-1", rev: 1 } });
    expect(calls[1]).toMatchObject({ id: "id-1", rev: 1, draft: "first, more" });
  });

  it("a dropped connection keeps the same id, and checks the server before creating again", async () => {
    const reconcile = vi.fn(async () => null);
    const { c, calls, cfg } = harness({ reconcile });
    c.open("trade:t1", { id: null, rev: 0 }, cfg);
    c.edit("trade:t1", "first");
    c.flush("trade:t1");
    await settle();
    calls[0]!.reject();
    await settle();
    expect(c.view("trade:t1")).toMatchObject({ phase: "retry", persisted: false, ack: { id: "id-1", rev: 0 } });
    c.retry("trade:t1");
    await settle();
    expect(reconcile).toHaveBeenCalledTimes(1);
    expect(calls[1]).toMatchObject({ id: "id-1", rev: 0 });
  });

  it("a lost answer whose create landed carries on from that rev (exactly one row)", async () => {
    const reconcile = vi.fn(async (): Promise<ExistingNote> => ({ id: "id-1", rev: 1, trashed: false }));
    const { c, calls, cfg } = harness({ reconcile });
    c.open("trade:t1", { id: null, rev: 0 }, cfg);
    c.edit("trade:t1", "first");
    c.flush("trade:t1");
    await settle();
    calls[0]!.reject();
    await settle();
    c.edit("trade:t1", "first and second");
    await vi.advanceTimersByTimeAsync(800);
    expect(calls[1]).toMatchObject({ id: "id-1", rev: 1, draft: "first and second" });
    expect(c.view("trade:t1")!.persisted).toBe(true);
  });

  it("a refused create finds the other device's note: no blind retry, the text is kept, Restore is offered for a trashed one", async () => {
    const reconcile = vi.fn(async (): Promise<ExistingNote> => ({ id: "other", rev: 4, trashed: true }));
    const { c, calls, cfg } = harness({ reconcile });
    c.open("trade:t1", { id: null, rev: 0 }, cfg);
    c.edit("trade:t1", "mine");
    c.flush("trade:t1");
    await settle();
    calls[0]!.resolve({ ok: false, message: "Refused" });
    await settle();
    expect(c.view("trade:t1")).toMatchObject({ phase: "conflict", message: CREATE_CONFLICT, existing: { id: "other", trashed: true }, local: "mine", persisted: false });
    const restored = await c.restore("trade:t1", async (row) => {
      expect(row).toMatchObject({ id: "other", rev: 4 });
      return { ok: true, rev: 5 };
    });
    expect(restored.ok).toBe(true);
    expect(c.view("trade:t1")).toMatchObject({ local: "mine", phase: "conflict", serverRev: 5 });
    c.edit("trade:t1", "mine 2");
    await vi.advanceTimersByTimeAsync(2000);
    expect(calls).toHaveLength(1);
  });

  it("discard adopts the conflicting trade note without a second create", async () => {
    const reconcile = async (): Promise<ExistingNote> => ({ id: "other", rev: 2, trashed: false });
    const { c, calls, cfg } = harness({ reconcile });
    c.open("trade:t1", { id: null, rev: 0 }, cfg);
    c.edit("trade:t1", "mine");
    c.flush("trade:t1");
    await settle();
    calls[0]!.resolve({ ok: false, message: "Refused" });
    await settle();
    expect(c.discard("trade:t1", { id: "other", rev: 2 }, "other body")).toBe(true);
    c.edit("trade:t1", "other body plus edit");
    c.flush("trade:t1");
    await settle();
    expect(calls[1]).toMatchObject({ id: "other", rev: 2, draft: "other body plus edit" });
  });

  it("never resends a lost create over another device's later edit", async () => {
    const { c, calls, cfg } = harness({ reconcile: async () => ({ id: "id-1", rev: 2, trashed: false }) });
    c.open("trade:t", { id: null, rev: 0 }, cfg);
    c.edit("trade:t", "old");
    c.flush("trade:t");
    calls[0]!.reject();
    await settle();
    c.retry("trade:t");
    await settle();
    expect(calls).toHaveLength(1);
    expect(c.view("trade:t")).toMatchObject({ phase: "conflict", local: "old", existing: { rev: 2 } });
  });

  it("keeps the acknowledged snapshot across stale navigation and protects in-flight menu work", async () => {
    const { c, calls, cfg } = harness();
    const loaded = { id: "a", rev: 1 };
    c.open("a", loaded, cfg);
    c.edit("a", "new");
    c.flush("a");
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect(c.open("a", loaded, { ...cfg, snapshot: "old" })).toMatchObject({ saved: "new", ack: { rev: 2 } });
    const fav = c.mutate("a", async () => ({ ok: true, rev: 3 }));
    expect(c.hasOutstanding()).toBe(true);
    await fav;
    expect(c.hasOutstanding()).toBe(false);
  });

  it("checks a deferred trashed row before pumping another draft", async () => {
    const { c, calls, cfg } = harness();
    c.open("a", { id: "a", rev: 1 }, cfg);
    c.edit("a", "one");
    c.flush("a");
    c.edit("a", "two");
    c.hydrate("a", { id: "a", rev: 3, trashed: true });
    calls[0]!.resolve({ ok: true, rev: 2 });
    await settle();
    expect(calls).toHaveLength(1);
    expect(c.view("a")).toMatchObject({ phase: "conflict", local: "two", existing: { trashed: true } });
  });

  it("Favorite is refused until the note exists", async () => {
    const { c, cfg } = harness();
    c.open("trade:t1", { id: null, rev: 0 }, cfg);
    const r = await c.mutate("trade:t1", async () => ({ ok: true, rev: 1 }));
    expect(r.ok).toBe(false);
  });
});
