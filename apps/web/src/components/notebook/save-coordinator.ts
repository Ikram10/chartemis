/**
 * The Notebook's save coordinator (S3 Live, docs/design/premium-notebook-live-plan.md §1–2).
 *
 * One queue per document (a trade note by its trade, your own note by its id, a journal day by its
 * date), kept in memory for the browser tab, so it outlives the editor that started it: leaving a note
 * mid-save, or coming back to it, never loses or reorders an edit.
 *
 * - One request per document at a time. Edits made meanwhile are coalesced into the next save, and
 *   Favorite, Move, Trash and Restore wait their turn behind them.
 * - The rev only advances from a successful response. A newer server version never meets older local
 *   text: the coordinator stops, keeps the text and asks.
 * - A trade note gets its id on the first real edit and keeps it through retries. A create whose answer
 *   was lost, or refused, is reconciled with the server before anything is sent again.
 * - Nothing is written to browser storage. A change of signed-in user drops every queue unseen.
 */

export type SendResult = { readonly ok: true; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

/** What the server holds for a document that has no confirmed id yet (a trade note). */
export interface ExistingNote {
  readonly id: string;
  readonly rev: number;
  readonly trashed: boolean;
}

export interface Ack {
  readonly trashed?: boolean;
  /** Null until a first save allocates one (a trade note before its row exists). */
  readonly id: string | null;
  readonly rev: number;
}

export interface DocConfig<D> {
  readonly snapshot?: D;
  /** Save the draft on the acknowledged id and rev. */
  readonly send: (ack: { readonly id: string; readonly rev: number }, draft: D) => Promise<SendResult>;
  /** A trade note: what the server holds for this trade now. Throws when that can't be read. */
  readonly reconcile?: () => Promise<ExistingNote | null>;
  /** Combine a waiting draft with a newer one (a move stays a move). Default: the newer one. */
  readonly merge?: (waiting: D, next: D) => D;
  /** Where to open the document again (the notice for a document whose editor has gone). */
  readonly href?: string;
  /** Its name in that notice. */
  readonly label?: string;
}

export type Phase = "idle" | "pending" | "saving" | "saved" | "retry" | "conflict" | "refused";

export interface DocView<D> {
  readonly key: string;
  readonly phase: Phase;
  readonly message: string | null;
  readonly ack: Ack;
  /** The document has a row on the server (a trade note after its first successful save). */
  readonly persisted: boolean;
  /** The newest text not yet acknowledged: a waiting draft, else the one being sent. */
  readonly local: D | null;
  readonly saved: D | null;
  /** A conflict on create: the note the server already has for this trade. */
  readonly existing: ExistingNote | null;
  /** A newer server rev seen while local text was outstanding (a save from another device). */
  readonly serverRev: number | null;
  /** Bumped when a newer server version is adopted: the editor shows the loaded body again. */
  readonly remote: number;
  readonly outstanding: boolean;
  readonly href: string | null;
  readonly label: string | null;
  readonly mounted: number;
}

export const DELAY = 800;
export const DELETED = "This note was deleted. Your text is still here.";
export const TRANSIENT = "That didn't save. Check your connection, then try again. Your text is kept here.";
export const CONFLICT = "This note changed on another device or tab. Your text is kept here: choose which version to keep.";
export const CREATE_CONFLICT = "A note for this trade already exists. Your text is kept here: choose which version to keep.";
const UNCHECKED = "We couldn't check whether this note was saved. Your text is kept here; try again.";
const WAITING = "Waiting for the note's other changes to be resolved.";

interface Mutation {
  readonly run: (ack: { readonly id: string; readonly rev: number }) => Promise<SendResult>;
  readonly dropsDraft: boolean;
  readonly resolve: (r: SendResult) => void;
}

interface Doc<D> {
  readonly key: string;
  cfg: DocConfig<D>;
  ack: Ack;
  persisted: boolean;
  saved: D | null;
  pending: D | null;
  inFlight: D | null;
  mutations: Mutation[];
  running: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  phase: Phase;
  message: string | null;
  blocked: boolean;
  /** A create may have reached the server without its answer: check before creating again. */
  uncertain: boolean;
  existing: ExistingNote | null;
  serverRev: number | null;
  remote: number;
  mounted: number;
  /** A request is out. */
  busy: boolean;
  /** What the page loaded while a request was out: judged once its answer is in. */
  deferred: { ack: Ack; snapshot?: D } | null;
}

type Listener = () => void;

export interface CoordinatorOptions {
  readonly delay?: number;
  readonly newId?: () => string;
}

export class SaveCoordinator {
  private readonly failureListeners = new Set<Listener>();
  private readonly deletedIds = new Set<string>();
  private readonly docs = new Map<string, Doc<unknown>>();
  private readonly views = new Map<string, DocView<unknown>>();
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly anyListeners = new Set<Listener>();
  private identity: string | null = null;
  private paused = false;
  private lockGeneration = 0;
  /** Bumped on an identity change: answers for an older generation are ignored. */
  private gen = 0;
  private readonly delay: number;
  private readonly newId: () => string;

  constructor(opts: CoordinatorOptions = {}) {
    this.delay = opts.delay ?? DELAY;
    this.newId = opts.newId ?? (() => crypto.randomUUID());
  }

  get owner() { return this.identity; }

  get locked() { return this.paused; }
  get lockVersion() { return this.lockGeneration; }

  /** Session loss hides the entire workspace. Never replay queued menu actions on return. */
  lock(): void {
    // Even a second sign-out invalidates any verification already in flight.
    this.lockGeneration++;
    if (!this.identity || this.paused) return;
    this.paused = true;
    for (const d of this.docs.values()) {
      this.clearTimer(d);
      for (const m of d.mutations.splice(0)) m.resolve({ ok: false, message: WAITING });
      if (d.pending !== null && !d.blocked) this.block(d, "retry", TRANSIENT);
    }
    for (const listener of this.anyListeners) listener();
  }

  /** Called only with the identity from the authenticated, uncached recovery endpoint. */
  resumeVerified(id: string, version: number): boolean {
    if (!this.paused || !id || version !== this.lockGeneration) return false;
    if (this.identity !== id) {
      this.setIdentity(null);
      return false;
    }
    this.paused = false;
    for (const listener of this.anyListeners) listener();
    return true;
  }

  /** Bind to the signed-in user. Another user drops every queue, unsent text included, unseen. */
  setIdentity(id: string | null): void {
    if (id === this.identity || (this.paused && id !== null)) return;
    const changed = this.identity !== null;
    this.identity = id;
    if (!changed) {
      for (const l of this.anyListeners) l();
      return;
    }
    this.gen++;
    const keys = [...this.docs.keys()];
    for (const d of this.docs.values()) {
      this.clearTimer(d);
      for (const m of d.mutations) m.resolve({ ok: false, message: WAITING });
    }
    this.deletedIds.clear();
    this.docs.clear();
    this.views.clear();
    for (const k of keys) this.emit(k);
    if (!keys.length) for (const l of this.anyListeners) l();
  }

  /** Open (or re-open) a document with what the page loaded for it, and its latest config. */
  open<D>(key: string, loaded: Ack, cfg: DocConfig<D>, opts: { silent?: boolean } = {}): DocView<D> {
    const deleted = loaded.id && this.deletedIds.has(loaded.id) && cfg.reconcile;
    if (deleted) {
      loaded = { id: null, rev: 0 };
      cfg = { ...cfg, snapshot: undefined };
    }
    let d = this.docs.get(key) as Doc<D> | undefined;
    if (!d) {
      d = {
        key,
        cfg,
        ack: loaded,
        persisted: loaded.id !== null && loaded.rev > 0,
        saved: cfg.snapshot ?? null,
        pending: null,
        inFlight: null,
        mutations: [],
        running: false,
        timer: null,
        phase: "idle",
        message: null,
        blocked: false,
        uncertain: false,
        existing: null,
        serverRev: null,
        remote: deleted ? 1 : 0,
        mounted: 0,
        busy: false,
        deferred: null,
      };
      this.docs.set(key, d as Doc<unknown>);
      // Silent: created while a component renders, so nobody is notified (they read it as they render).
      this.emit(key, !opts.silent);
    } else {
      d.cfg = cfg;
      if (d.saved === null && loaded.id === d.ack.id && loaded.rev === d.ack.rev) d.saved = cfg.snapshot ?? null;
      if (loaded.id === null && d.persisted && cfg.reconcile && !d.running) {
        void this.checkTradeRow(d as Doc<unknown>);
      } else {
        this.hydrate(key, loaded, cfg.snapshot);
      }
    }
    return this.view<D>(key)!;
  }

  /**
   * The page brought this document again. An older or equal rev is a stale response and is ignored; a
   * newer one is adopted only when nothing local is outstanding, otherwise it is a conflict.
   */
  hydrate(key: string, loaded: Ack, snapshot?: unknown): void {
    const d = this.docs.get(key);
    if (this.paused || !d || loaded.id === null || this.deletedIds.has(loaded.id) || loaded.rev <= d.ack.rev) return;
    // The page may bring our own save's result before its answer is in (a create or a move refreshes
    // the list): wait for the answer, then judge.
    if (d.busy) {
      if (!d.deferred || loaded.rev > d.deferred.ack.rev) d.deferred = { ack: loaded, snapshot };
      return;
    }
    if (loaded.rev < (d.serverRev ?? 0)) return;
    if (this.isOutstanding(d)) {
      d.serverRev = loaded.rev;
      d.existing = { id: loaded.id, rev: loaded.rev, trashed: !!loaded.trashed };
      this.block(d, "conflict", d.ack.rev === 0 ? CREATE_CONFLICT : CONFLICT);
      return;
    }
    d.saved = snapshot ?? null;
    d.ack = loaded;
    d.persisted = true;
    d.uncertain = false;
    d.existing = null;
    d.serverRev = null;
    d.blocked = false;
    d.phase = "idle";
    d.message = null;
    d.remote++;
    this.emit(key);
  }

  /** A newer local snapshot of the document: saved after the delay, or with the next flush. */
  edit<D>(key: string, draft: D): void {
    const d = this.docs.get(key) as Doc<D> | undefined;
    if (this.paused || !d) return;
    d.pending = d.pending !== null && d.cfg.merge ? d.cfg.merge(d.pending, draft) : draft;
    // A plain refusal waits for the next edit (the text may now be valid); a conflict waits for a choice.
    if (d.blocked && d.phase === "refused") d.blocked = false;
    if (d.blocked) return this.emit(key);
    if (d.phase !== "retry") d.phase = d.running ? "saving" : "pending";
    this.arm(d as Doc<unknown>);
    this.emit(key);
  }

  /** Send what is waiting now (blur, leaving the note, a template replacing the body). */
  flush(key: string): void {
    const d = this.docs.get(key);
    if (!d) return;
    this.clearTimer(d);
    void this.pump(d);
  }

  flushAll(): void {
    for (const k of this.docs.keys()) this.flush(k);
  }

  /** Try again after a dropped connection, or a refusal. Never after a conflict. */
  retry(key: string): void {
    const d = this.docs.get(key);
    if (this.paused || !d || d.phase === "conflict") return;
    d.blocked = false;
    d.message = null;
    void this.pump(d);
  }

  /**
   * Favorite, Move, Trash, Restore, Delete: queued behind any edit, sent on the acknowledged rev.
   * `dropsDraft`: after it succeeds, a later waiting edit is never sent (the note went to the trash).
   */
  mutate(key: string, run: Mutation["run"], opts: { dropsDraft?: boolean } = {}): Promise<SendResult> {
    const d = this.docs.get(key);
    if (!d) return Promise.resolve({ ok: false, message: "This note isn't open." });
    if (d.blocked && d.phase === "retry") return Promise.resolve({ ok: false, message: DELETED });
    if (this.paused || (d.blocked && d.phase === "conflict")) return Promise.resolve({ ok: false, message: WAITING, conflict: !this.paused });
    return new Promise<SendResult>((resolve) => {
      d.mutations.push({ run, dropsDraft: opts.dropsDraft ?? false, resolve });
      d.blocked = false;
      this.clearTimer(d);
      void this.pump(d);
    });
  }

  /** Pair the displayed version with its body before accepting any more edits. */
  discard(key: string, loaded: Ack, snapshot: unknown): boolean {
    const d = this.docs.get(key);
    if (this.paused || !d || d.running || d.phase !== "conflict" || !loaded.id) return false;
    if (loaded.rev < (d.serverRev ?? d.existing?.rev ?? d.ack.rev + 1)) return false;
    if (loaded.id !== (d.existing?.id ?? d.ack.id)) return false;
    this.clearTimer(d);
    d.pending = null;
    d.ack = loaded;
    d.saved = snapshot;
    d.persisted = loaded.rev > 0;
    d.blocked = false;
    d.uncertain = false;
    d.existing = null;
    d.serverRev = null;
    d.phase = "idle";
    d.message = null;
    d.remote++;
    this.emit(key);
    return true;
  }

  /** Restore only the confirmed trashed row. The local draft stays blocked for comparison. */
  async restore(key: string, run: Mutation["run"]): Promise<SendResult> {
    const d = this.docs.get(key);
    const row = d?.existing;
    if (this.paused || !d || d.running || d.phase !== "conflict" || !row?.trashed) return { ok: false, message: WAITING };
    const gen = this.gen;
    d.running = d.busy = true;
    this.emit(key);
    let result: SendResult;
    try {
      result = await run(row);
    } catch {
      result = { ok: false, message: TRANSIENT };
    }
    if (gen !== this.gen) return { ok: false, message: WAITING };
    d.running = d.busy = false;
    if (result.ok) {
      d.existing = { id: row.id, rev: result.rev, trashed: false };
      d.serverRev = result.rev;
    } else {
      d.message = result.message;
      if (result.conflict) await this.checkTradeRow(d);
    }
    this.applyDeferred(d);
    this.emit(key);
    return result;
  }

  /** A cached empty page is not evidence of deletion. Confirm against all rows, including trash. */
  private async checkTradeRow(d: Doc<unknown>): Promise<void> {
    if (this.paused || !d.cfg.reconcile) return;
    const { ack, cfg, existing, phase } = d;
    const version = this.lockVersion;
    let row: ExistingNote | null;
    try {
      row = await d.cfg.reconcile();
    } catch {
      return; // A failed read never authorizes a fresh create.
    }
    if (this.docs.get(d.key) !== d || this.paused || this.lockVersion !== version ||
        d.ack !== ack || d.cfg !== cfg || d.existing !== existing || d.phase !== phase || d.busy) return;
    if (row) {
      if (d.phase === "conflict") {
        d.existing = row;
        d.serverRev = row.rev;
        this.emit(d.key);
      }
      return;
    }
    this.clearTimer(d);
    if (ack.id && d.persisted) this.deletedIds.add(ack.id);
    d.ack = { id: null, rev: 0 };
    d.saved = null;
    d.persisted = false;
    d.uncertain = false;
    d.existing = null;
    d.serverRev = null;
    if (d.pending !== null) {
      d.phase = "retry";
      d.message = DELETED;
      d.blocked = true;
    } else {
      d.phase = "idle";
      d.message = null;
      d.blocked = false;
      d.remote++;
    }
    this.emit(d.key);
  }

  /** Empty trash must not evict a replacement note or an outstanding edit. */
  forgetDeleted(ids: ReadonlySet<string>): void {
    for (const d of this.docs.values()) {
      if (d.ack.id && ids.has(d.ack.id) && !this.isOutstanding(d)) {
        this.deletedIds.add(d.ack.id);
        this.forget(d.key);
      }
    }
  }

  /** Forget a document (deleted for good). */
  forget(key: string): void {
    const d = this.docs.get(key);
    if (!d) return;
    this.clearTimer(d);
    this.docs.delete(key);
    this.views.delete(key);
    this.emit(key);
  }

  /** An editor is showing this document (the notice lists only documents nobody is showing). */
  attach(key: string): () => void {
    const d = this.docs.get(key);
    if (!d) return () => {};
    d.mounted++;
    this.emit(key);
    return () => {
      d.mounted = Math.max(0, d.mounted - 1);
      // Leaving the note: send what is waiting at once.
      if (d.mounted === 0 && d.timer) this.flush(key);
      this.emit(key);
    };
  }

  view<D>(key: string): DocView<D> | null {
    if (this.paused) return null;
    return (this.views.get(key) as DocView<D> | undefined) ?? null;
  }

  /** Every document with work outstanding or needing a choice. */
  attention(): DocView<unknown>[] {
    if (this.paused) return [];
    return [...this.views.values()].filter((v) => v.outstanding || v.phase === "retry" || v.phase === "conflict" || v.phase === "refused");
  }

  hasOutstanding(): boolean {
    for (const d of this.docs.values()) if (this.isOutstanding(d)) return true;
    return false;
  }

  subscribe(key: string, l: Listener): () => void {
    let set = this.listeners.get(key);
    if (!set) this.listeners.set(key, (set = new Set()));
    set.add(l);
    return () => set!.delete(l);
  }

  subscribeFailure(l: Listener): () => void {
    this.failureListeners.add(l);
    return () => this.failureListeners.delete(l);
  }

  subscribeAll(l: Listener): () => void {
    this.anyListeners.add(l);
    return () => this.anyListeners.delete(l);
  }

  // ———————————————————————————————————————————————————————————————————————————————

  private isOutstanding(d: Doc<unknown>): boolean {
    return d.busy || d.pending !== null || d.inFlight !== null || d.mutations.length > 0;
  }

  private arm(d: Doc<unknown>): void {
    this.clearTimer(d);
    d.timer = setTimeout(() => {
      d.timer = null;
      void this.pump(d);
    }, this.delay);
  }

  private clearTimer(d: Doc<unknown>): void {
    if (d.timer) clearTimeout(d.timer);
    d.timer = null;
  }

  private block(d: Doc<unknown>, phase: "conflict" | "refused" | "retry", message: string): void {
    d.blocked = phase !== "retry";
    d.phase = phase;
    d.message = message;
    this.clearTimer(d);
    if (phase === "conflict") for (const m of d.mutations.splice(0)) m.resolve({ ok: false, message: WAITING });
    this.emit(d.key);
    if (!this.paused && phase !== "conflict") {
      for (const listener of this.failureListeners) listener();
    }
  }

  private settle(d: Doc<unknown>): void {
    if (d.blocked || d.phase === "retry") return;
    d.phase = d.pending !== null ? (d.timer ? "pending" : "saving") : d.mutations.length ? "saving" : "saved";
    d.message = null;
  }

  private applyDeferred(d: Doc<unknown>) {
    const later = d.deferred;
    d.deferred = null;
    if (later) this.hydrate(d.key, later.ack, later.snapshot);
  }

  private async pump(d: Doc<unknown>): Promise<void> {
    if (this.paused || d.running || d.blocked) return;
    const gen = this.gen;
    d.running = true;
    try {
      while (!this.paused && !d.blocked && gen === this.gen) {
        if (d.pending !== null) {
          if (d.ack.rev === 0 && d.uncertain && d.cfg.reconcile) {
            if (!(await this.reconcileCreate(d, gen))) return;
            continue;
          }
          this.clearTimer(d);
          const draft = d.pending;
          d.pending = null;
          d.inFlight = draft;
          // The first real edit of a note without a row gets its id here, kept through every retry.
          if (d.ack.id === null) d.ack = { id: this.newId(), rev: 0 };
          const ack = { id: d.ack.id!, rev: d.ack.rev };
          d.phase = "saving";
          d.message = null;
          this.emit(d.key);
          let res: SendResult;
          d.busy = true;
          try {
            res = await d.cfg.send(ack, draft);
          } catch {
            if (gen !== this.gen) return;
            d.busy = false;
            d.inFlight = null;
            // Drafts are whole snapshots: a newer edit replaces the one that failed.
            d.pending ??= draft;
            if (ack.rev === 0) d.uncertain = true;
            this.block(d, "retry", TRANSIENT);
            return;
          }
          if (gen !== this.gen) return;
          d.busy = false;
          d.inFlight = null;
          if (res.ok) {
            d.ack = { id: ack.id, rev: res.rev };
            d.saved = draft;
            d.persisted = true;
            d.uncertain = false;
            this.applyDeferred(d);
            this.settle(d);
            this.emit(d.key);
            continue;
          }
          d.pending ??= draft;
          if (res.conflict) {
            this.block(d, "conflict", ack.rev === 0 ? CREATE_CONFLICT : CONFLICT);
            if (ack.rev > 0 && d.cfg.reconcile) await this.checkTradeRow(d);
            return;
          }
          if (ack.rev === 0 && d.cfg.reconcile) {
            if (this.paused) {
              d.uncertain = true;
              this.block(d, "retry", TRANSIENT);
              return;
            }
            // A refused create: never retried blindly. Is there already a note for this trade?
            d.uncertain = true;
            let found: ExistingNote | null;
            try {
              found = await d.cfg.reconcile();
            } catch {
              if (gen !== this.gen || d.blocked) return;
              this.block(d, "retry", UNCHECKED);
              return;
            }
            if (gen !== this.gen || d.blocked) return;
            if (found) {
              d.existing = found;
              this.block(d, "conflict", CREATE_CONFLICT);
              return;
            }
          }
          this.block(d, "refused", res.message);
          return;
        }
        const m = d.mutations.shift();
        if (!m) break;
        if (d.ack.id === null) {
          m.resolve({ ok: false, message: "This note isn't saved yet." });
          continue;
        }
        d.phase = "saving";
        d.busy = true;
        this.emit(d.key);
        let res: SendResult;
        try {
          res = await m.run({ id: d.ack.id, rev: d.ack.rev });
        } catch {
          res = { ok: false, message: TRANSIENT };
        }
        if (gen !== this.gen) {
          m.resolve({ ok: false, message: WAITING });
          return;
        }
        d.busy = false;
        if (res.ok) {
          d.ack = { id: d.ack.id, rev: res.rev };
          if (m.dropsDraft) {
            d.pending = null;
            this.clearTimer(d);
          }
          this.settle(d);
        } else if (res.conflict) {
          m.resolve(res);
          if (d.pending !== null) {
            this.block(d, "conflict", CONFLICT);
          } else {
            // No draft to compare. Refresh the row and require a new click, even for Delete.
            for (const queued of d.mutations.splice(0)) queued.resolve({ ok: false, message: res.message, conflict: true });
            d.phase = "idle";
            d.message = null;
          }
          return;
        } else {
          this.settle(d);
        }
        this.applyDeferred(d);
        m.resolve(res);
        this.emit(d.key);
      }
    } finally {
      if (gen === this.gen) {
        d.running = false;
        d.busy = false;
        if (!d.blocked && d.phase === "saving" && d.pending === null && !d.mutations.length) d.phase = "saved";
        if (this.paused && d.pending !== null && !d.blocked) this.block(d, "retry", TRANSIENT);
        this.applyDeferred(d);
        this.emit(d.key);
      }
    }
  }

  /** Before creating again after a lost or refused answer: did the create land, or is there another note? */
  private async reconcileCreate(d: Doc<unknown>, gen: number): Promise<boolean> {
    let found: ExistingNote | null;
    try {
      found = await d.cfg.reconcile!();
    } catch {
      if (gen !== this.gen || d.blocked) return false;
      this.block(d, "retry", UNCHECKED);
      return false;
    }
    if (gen !== this.gen || d.blocked) return false;
    d.uncertain = false;
    if (!found) return true;
    if (found.id === d.ack.id && found.rev === 1 && !found.trashed) {
      // Our create landed; its answer was lost. Carry on from its rev.
      d.ack = { id: found.id, rev: found.rev };
      d.persisted = true;
      this.emit(d.key);
      return true;
    }
    d.existing = found;
    this.block(d, "conflict", CREATE_CONFLICT);
    return false;
  }

  private emit(key: string, notify = true): void {
    const d = this.docs.get(key);
    if (d) {
      this.views.set(key, {
        key,
        phase: d.phase,
        message: d.message,
        ack: d.ack,
        persisted: d.persisted,
        local: d.pending ?? d.inFlight,
        saved: d.saved,
        existing: d.existing,
        serverRev: d.serverRev,
        remote: d.remote,
        outstanding: this.isOutstanding(d),
        href: d.cfg.href ?? null,
        label: d.cfg.label ?? null,
        mounted: d.mounted,
      });
    } else this.views.delete(key);
    if (!notify) return;
    for (const l of this.listeners.get(key) ?? []) l();
    for (const l of this.anyListeners) l();
  }
}

/** The tab's one coordinator: it lives as long as the page does, across signed-in route changes. */
let shared: SaveCoordinator | null = null;
export function noteSaves(): SaveCoordinator {
  return (shared ??= new SaveCoordinator());
}

export const tradeNoteKey = (tradeId: string) => `trade:${tradeId}`;
export const ownNoteKey = (id: string) => `note:${id}`;
export const dayKey = (day: string) => `day:${day}`;
export const noteKeyOf = (note: { readonly id: string; readonly tradeId: string | null }) => (note.tradeId ? tradeNoteKey(note.tradeId) : ownNoteKey(note.id));
