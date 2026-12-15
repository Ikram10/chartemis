import { reviewPayload, reviewProblems } from "@chartemis/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_QUEUE, LAB_SOURCE, PRACTICE_QUEUE } from "../../lab/grading-lab";
import { autoResults, createGrading, gradeView, newDraft, stopNeeded, withFreshAuto, type GradingSource } from "./engine";

const NOW = Date.UTC(2026, 10, 27, 12);

describe("the engine's grade makes a review save_review accepts (core reviewProblems)", () => {
  for (const slug of [...PRACTICE_QUEUE.filter((s) => !DEFAULT_QUEUE.includes(s)), "19-nov"]) {
    it(`${slug}: every rule met, needed tags picked`, () => {
      const g = createGrading(LAB_SOURCE);
      const s = g.getState();
      s.markAllMet(slug);
      // The needed tags (pick-one setups, say): the first of each required category.
      const model = LAB_SOURCE.models.find((m) => m.id === s.draft(slug).modelId)!;
      const needed = LAB_SOURCE.library.filter((c) => c.required && (c.models.length === 0 || c.models.includes(model.id))).map((c) => c.tags.find((t) => t.models.length === 0 || t.models.includes(model.id))!.id);
      s.change(slug, (d) => ({ ...d, tagIds: needed }));
      const p = g.getState().prepare(slug, NOW);
      expect(p.problems).toEqual([]);
      const payload = reviewPayload({ tradeId: slug, discretionary: false, snapshot: p.grade!.snapshot, verdict: p.view.verdict, aPlus: p.view.aPlus, tagIds: p.view.tagIds, emotion: null, seconds: p.grade!.seconds });
      expect(reviewProblems(payload)).toEqual([]);
      expect(payload.modelId).toBe(model.id);
    });
  }

  it("one section's rest marked met touches only that section's blank rules, and Undo takes it back (V1.1 P0-6)", () => {
    const g = createGrading(LAB_SOURCE);
    const s = g.getState();
    const model = LAB_SOURCE.models.find((m) => m.id === s.draft("19-nov").modelId)!;
    const [first, second] = model.groups.filter((gr) => !gr.archived && gr.rules.some((r) => !r.archived && r.kind !== "info"));
    const firstRules = first!.rules.filter((r) => !r.archived && r.kind !== "info");
    s.change("19-nov", (d) => ({ ...d, results: { [firstRules[0]!.id]: "missed" } }));
    g.getState().markAllMet("19-nov", first!.id);
    const results = g.getState().draft("19-nov").results;
    expect(results[firstRules[0]!.id]).toBe("missed");
    for (const r of firstRules.slice(1)) expect(results[r.id]).toBe("met");
    for (const r of second!.rules) expect(results[r.id]).toBeUndefined();
    expect(g.getState().undoLast("19-nov")).toBe(true);
    expect(Object.keys(g.getState().draft("19-nov").results)).toEqual([firstRules[0]!.id]);
  });

  it("a trade with no R can't be prepared until its stop is typed", () => {
    const g = createGrading(LAB_SOURCE);
    g.getState().markAllMet("12-oct");
    expect(g.getState().prepare("12-oct", NOW).grade).toBeNull();
  });

  it("commit keeps the grade; prepare alone keeps nothing", () => {
    const g = createGrading(LAB_SOURCE);
    g.getState().markAllMet("19-nov");
    g.getState().prepare("19-nov", NOW);
    expect(g.getState().saved["19-nov"]).toBeUndefined();
  });
});

describe("the trade's own settings reach the grade (rules-auditor, 27 Nov)", () => {
  const t19 = LAB_SOURCE.trades["19-nov"]!;
  const withTrade = (over: Partial<typeof t19>): GradingSource => ({ ...LAB_SOURCE, trades: { ...LAB_SOURCE.trades, "19-nov": { ...t19, ...over } } });

  it("win, loss or breakeven on the account's band: +1.95R is breakeven on a ±2R account", () => {
    const src = withTrade({ breakevenR: 2 });
    expect(gradeView(src, "19-nov", newDraft(src, "19-nov")).outcome).toBe("breakeven");
    expect(gradeView(LAB_SOURCE, "19-nov", newDraft(LAB_SOURCE, "19-nov")).outcome).toBe("winner");
  });

  it("the drawdown cut lowers the cap (Q87): 1% risk is over a 0.5% cut cap", () => {
    const src = withTrade({ reducedRisk: true });
    const v = gradeView(src, "19-nov", newDraft(src, "19-nov"));
    expect(v.capPct).toBe(LAB_SOURCE.risk.drawdown?.reducedRiskPct ?? null);
    expect(v.overCap).toBe(true);
  });

  it("Q141: A+ needs the risk checked: no Risk per trade (no cap) or no balance before the trade withholds it", () => {
    const g = createGrading(LAB_SOURCE);
    g.getState().markAllMet("19-nov");
    const d = g.getState().draft("19-nov");
    expect(gradeView(LAB_SOURCE, "19-nov", d).aPlus).toBe(true);
    const noCap: GradingSource = { ...LAB_SOURCE, risk: { ...LAB_SOURCE.risk, maxRiskPct: null } };
    expect(gradeView(noCap, "19-nov", d).capPct).toBeNull();
    expect(gradeView(noCap, "19-nov", d).aPlus).toBe(false);
    const noBalance = withTrade({ balanceBefore: null });
    expect(gradeView(noBalance, "19-nov", d).aPlus).toBe(false);
  });

  it("a trade logged as Discretionary starts so (Q101)", () => {
    const src = withTrade({ loggedDiscretionary: true });
    expect(newDraft(src, "19-nov").discretionary).toBe(true);
  });

  it("a re-grade starts from the grade saved (Q136)", () => {
    const src = withTrade({ previous: { modelId: "slq", discretionary: false, results: { x: "met" }, reasons: {}, tagIds: ["t"], emotion: "Calm", executionStars: 4, gradedOn: "27 Nov 2026", changedSince: false } });
    expect(newDraft(src, "19-nov")).toMatchObject({ modelId: "slq", results: { x: "met" }, tagIds: ["t"], emotion: "Calm", executionStars: 4 });
  });

  it("an archived Mistakes tag is never added by a missed rule (0021 skips it too)", () => {
    const model = LAB_SOURCE.models.find((m) => m.id === "slq")!;
    const hard = model.groups.flatMap((g) => g.rules).find((r) => r.kind === "hard" && r.mistakeTagId)!;
    const library = LAB_SOURCE.library.map((c) => ({ ...c, tags: c.tags.map((tg) => (tg.id === hard.mistakeTagId ? { ...tg, archived: true } : tg)) }));
    const src = { ...LAB_SOURCE, library };
    const d = { ...newDraft(src, "19-nov"), results: { [hard.id]: "missed" as const } };
    expect(gradeView(src, "19-nov", d).tagIds).not.toContain(hard.mistakeTagId);
    expect(gradeView(LAB_SOURCE, "19-nov", d).tagIds).toContain(hard.mistakeTagId);
  });
});

describe("a backtest session's trade (guardrail 6, 6B-i)", () => {
  const t19 = LAB_SOURCE.trades["19-nov"]!;
  const other = LAB_SOURCE.models.find((m) => m.id !== t19.loggedModelId)!;
  const src: GradingSource = { ...LAB_SOURCE, trades: { ...LAB_SOURCE.trades, "19-nov": { ...t19, lockedModelId: other.id, previous: null } } };

  it("starts on the session's model, whatever was logged or suggested", () => {
    expect(newDraft(src, "19-nov").modelId).toBe(other.id);
  });

  it("doesn't restart a re-grade from a saved grade on another model", () => {
    const prev = { modelId: t19.loggedModelId, discretionary: false, results: {}, reasons: {}, tagIds: [], emotion: null, executionStars: null, gradedOn: "1 Dec 2026", changedSince: false };
    const regrade: GradingSource = { ...src, trades: { ...src.trades, "19-nov": { ...src.trades["19-nov"]!, previous: prev } } };
    expect(newDraft(regrade, "19-nov").modelId).toBe(other.id);
  });
});

describe("auto-checked rules (V1.1 P1-10)", () => {
  it("pre-fill Met or Missed from the trade on a first grade, and leave other rules blank", () => {
    const slug = "19-nov";
    const modelId = newDraft(LAB_SOURCE, slug).modelId!;
    const model = LAB_SOURCE.models.find((m) => m.id === modelId)!;
    const [stopRule, windowRule, plain] = model.groups.flatMap((g) => g.rules).filter((r) => !r.archived && r.kind !== "info" && r.appliesTo === "always");
    const src: GradingSource = {
      ...LAB_SOURCE,
      models: LAB_SOURCE.models.map((m) =>
        m.id !== modelId
          ? m
          : { ...m, groups: m.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.id === stopRule!.id ? { ...r, autoCheck: "stop" as const } : r.id === windowRule!.id ? { ...r, autoCheck: "window" as const } : r)) })) },
      ),
    };
    const d = newDraft(src, slug);
    const t = src.trades[slug]!;
    expect(d.results[stopRule!.id]).toBe(t.rResult.kind === "ok" ? "met" : "missed");
    expect(d.results[windowRule!.id]).toBe(t.window !== null ? "met" : "missed");
    expect(d.results[plain!.id]).toBeUndefined();
    // Without auto-checks nothing is pre-filled, as before.
    const noAuto: GradingSource = { ...LAB_SOURCE, models: LAB_SOURCE.models.map((m) => ({ ...m, groups: m.groups.map((g) => ({ ...g, rules: g.rules.map((r) => ({ ...r, autoCheck: null })) })) })) };
    expect(newDraft(noAuto, slug).results).toEqual({});
  });

  it("follow the Discretionary flag on the risk cap, and keep a result set by hand", () => {
    const slug = "19-nov";
    const modelId = newDraft(LAB_SOURCE, slug).modelId!;
    const model = LAB_SOURCE.models.find((m) => m.id === modelId)!;
    const [capRule, other] = model.groups.flatMap((g) => g.rules).filter((r) => !r.archived && r.kind !== "info" && r.appliesTo === "always");
    const src: GradingSource = {
      ...LAB_SOURCE,
      models: LAB_SOURCE.models.map((m) =>
        m.id !== modelId ? m : { ...m, groups: m.groups.map((g) => ({ ...g, rules: g.rules.map((r) => (r.id === capRule!.id || r.id === other!.id ? { ...r, autoCheck: "risk-cap" as const } : r)) })) },
      ),
    };
    const d = { ...newDraft(src, slug), discretionary: false };
    const v = gradeView(src, slug, d);
    expect(v.riskPct).not.toBeNull();
    expect(v.riskPct!).toBeGreaterThan(0.5); // about 1%: within your cap, above the 0.5% discretion cap
    const start = { ...d, results: autoResults(src, slug, { ...d, results: {} }) };
    expect(start.results[capRule!.id]).toBe("met");
    // You set the second rule yourself; it stays whatever the flag does.
    const handSet = { ...start, results: { ...start.results, [other!.id]: "na" as const } };
    const on = withFreshAuto(src, slug, handSet, { ...handSet, discretionary: true });
    expect(on.results[capRule!.id]).toBe("missed");
    expect(on.results[other!.id]).toBe("na");
    const off = withFreshAuto(src, slug, on, { ...on, discretionary: false });
    expect(off.results[capRule!.id]).toBe("met");
    expect(off.results[other!.id]).toBe("na");
  });
});

describe("the queue's Stop needed mark (audit, 7 Dec 2026)", () => {
  const oct = LAB_SOURCE.trades["12-oct"]!;
  const nov = LAB_SOURCE.trades["19-nov"]!;
  it("never on a trade with R", () => expect(stopNeeded(nov, undefined)).toBe(false));
  it("on a trade with no usable stop, until a draft gives one", () => {
    expect(stopNeeded(oct, undefined)).toBe(true);
    expect(stopNeeded(oct, { stopText: "" })).toBe(true);
    // On the profit side of a long: still no R.
    expect(stopNeeded(oct, { stopText: "1.13" })).toBe(true);
  });
  it("clears once a valid stop is typed, before Save", () => {
    expect(oct.sampleStop).not.toBeNull();
    expect(stopNeeded(oct, { stopText: String(oct.sampleStop) })).toBe(false);
  });
});

describe("draft conflict resolution preserves saved GradeSnapshot immutably (#179)", () => {
  const opts = { persistKey: "chartemis-grade-drafts:test", initialHideResults: true };
  beforeEach(() => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("limits hydration and revision changes to the active population across open tabs", async () => {
    const tab = async (slug: string) => {
      const g = createGrading({ ...LAB_SOURCE, trades: { [slug]: LAB_SOURCE.trades[slug]! }, queue: [slug] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const live = await tab("19-nov");
    const replay = await tab("12-oct");
    live.getState().change("19-nov", (d) => ({ ...d, executionStars: 4 }));
    live.getState().setDraftRev("19-nov", 7);
    replay.getState().change("12-oct", (d) => ({ ...d, stopText: "1.08" }));
    const reopened = await tab("19-nov");
    expect(reopened.getState().drafts).toEqual(live.getState().drafts);
    expect(reopened.getState().draftRevs).toEqual({ "19-nov": 7 });
    reopened.getState().discard("19-nov");
    const session = await tab("12-oct");
    expect(session.getState().drafts).toEqual(replay.getState().drafts);
    expect(session.getState().draftRevs).toEqual({});
    expect((await tab("19-nov")).getState().drafts).toEqual({});
  });

  it("two tabs on the same page never write a stale copy over each other's newer edit (#205 review)", async () => {
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]!, "12-oct": LAB_SOURCE.trades["12-oct"]! }, queue: ["19-nov", "12-oct"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const a = await tab();
    const b = await tab();
    a.getState().change("19-nov", (d) => ({ ...d, executionStars: 4 }));
    // Tab B edits a different trade; its stale (empty) copy of 19-nov must not overwrite A's edit.
    b.getState().change("12-oct", (d) => ({ ...d, stopText: "1.08" }));
    const reopened = await tab();
    expect(reopened.getState().drafts["19-nov"]?.executionStars).toBe(4);
    expect(reopened.getState().drafts["12-oct"]?.stopText).toBe("1.08");
    // A later edit in A on 19-nov still wins, and leaves B's 12-oct draft alone.
    a.getState().change("19-nov", (d) => ({ ...d, executionStars: 2 }));
    const again = await tab();
    expect(again.getState().drafts["19-nov"]?.executionStars).toBe(2);
    expect(again.getState().drafts["12-oct"]?.stopText).toBe("1.08");
  });

  it("a late successful push in one tab never writes its older body over another tab's newer edit of the same trade (#205 review)", async () => {
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]! }, queue: ["19-nov"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const a = await tab();
    a.getState().change("19-nov", (d) => ({ ...d, executionStars: 3 }));
    // A starts pushing its draft; meanwhile B opens the same trade and stores a newer edit.
    const b = await tab();
    b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 }));
    // A's delayed success lands: only its revision changes.
    a.getState().setDraftRev("19-nov", 9);
    // B closes before its own push: its browser copy must survive.
    const reopened = await tab();
    expect(reopened.getState().drafts["19-nov"]?.executionStars).toBe(5);
    expect(reopened.getState().draftRevs["19-nov"]).not.toBe(9);
  });

  it.each(["edit", "discard"] as const)("a stale offline tab's %s never erases another tab's unsynced edit of the same trade (#205 review)", async (action) => {
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]! }, queue: ["19-nov"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const seed = await tab();
    seed.getState().change("19-nov", (d) => ({ ...d, stopText: "1.0800" }));
    const a = await tab();
    const b = await tab();
    b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 }));
    // A still holds the original copy (no storage event in this test, as if it was frozen or offline).
    if (action === "edit") a.getState().change("19-nov", (d) => ({ ...d, stopText: "1.0790" }));
    else a.getState().discard("19-nov");
    await Promise.resolve();
    // B closes; the reopened draft is B's, and A is asked instead of overwriting.
    const reopened = await tab();
    expect(reopened.getState().drafts["19-nov"]?.executionStars).toBe(5);
    expect(reopened.getState().drafts["19-nov"]?.stopText).toBe("1.0800");
    expect(a.getState().conflicts["19-nov"]).toMatchObject({ local: true, theirs: { executionStars: 5 } });
    // Further edits in A wait for the choice; "Keep this one" then writes A's copy.
    a.getState().change("19-nov", (d) => ({ ...d, emotion: "Calm" as const }));
    expect((await tab()).getState().drafts["19-nov"]?.executionStars).toBe(5);
    a.getState().keepMine("19-nov");
    const kept = (await tab()).getState().drafts["19-nov"];
    expect(kept?.executionStars).not.toBe(5);
    expect(kept?.emotion).toBe("Calm");
  });

  it("a tab takes in another tab's stored edit at once, so its next edit builds on it", async () => {
    type Listener = (e: { key: string; newValue: string | null }) => void;
    const listeners = new Set<Listener>();
    vi.stubGlobal("window", { addEventListener: (_: string, f: Listener) => listeners.add(f), removeEventListener: (_: string, f: Listener) => listeners.delete(f) });
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]! }, queue: ["19-nov"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const a = await tab();
    const unwatch = a.watchStorage!();
    const b = await tab();
    b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 }));
    for (const f of listeners) f({ key: opts.persistKey, newValue: localStorage.getItem(opts.persistKey) });
    expect(a.getState().drafts["19-nov"]?.executionStars).toBe(5);
    a.getState().change("19-nov", (d) => ({ ...d, stopText: "1.0790" }));
    await Promise.resolve();
    expect(a.getState().conflicts["19-nov"]).toBeUndefined();
    const reopened = (await tab()).getState().drafts["19-nov"];
    expect(reopened?.executionStars).toBe(5);
    expect(reopened?.stopText).toBe("1.0790");
    // Unmounted: the store stops listening.
    unwatch();
    expect(listeners.size).toBe(0);
  });

  describe("an intervening write on another trade never hides a stale copy (#205 review)", () => {
    const both = { ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]!, "12-oct": LAB_SOURCE.trades["12-oct"]! }, queue: ["19-nov", "12-oct"] };
    const tab = async () => {
      const g = createGrading(both, opts);
      await g.persist!.rehydrate();
      return g;
    };

    it.each(["edit", "discard"] as const)("%s of the stale trade right after: asks, and the other tab's draft survives a reload", async (action) => {
      const seed = await tab();
      seed.getState().change("19-nov", (d) => ({ ...d, stopText: "1.0800" }));
      const a = await tab();
      const b = await tab();
      b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 })); // B updates X
      a.getState().change("12-oct", (d) => ({ ...d, stopText: "1.0700" })); // A edits Y before any event
      if (action === "edit") a.getState().change("19-nov", (d) => ({ ...d, stopText: "1.0790" }));
      else a.getState().discard("19-nov");
      await Promise.resolve();
      expect(a.getState().conflicts["19-nov"]).toMatchObject({ local: true, theirs: { executionStars: 5 } });
      const reopened = (await tab()).getState().drafts;
      expect(reopened["19-nov"]).toMatchObject({ executionStars: 5, stopText: "1.0800" });
      expect(reopened["12-oct"]?.stopText).toBe("1.0700");
    });

    it.each(["edit", "discard"] as const)("%s of the stale trade later: the newer copy was taken in first, so nothing is lost", async (action) => {
      const a = await tab();
      const b = await tab();
      b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 }));
      a.getState().change("12-oct", (d) => ({ ...d, stopText: "1.0700" }));
      await Promise.resolve(); // the write that found X stale takes B's copy in
      expect(a.getState().drafts["19-nov"]?.executionStars).toBe(5);
      if (action === "edit") a.getState().change("19-nov", (d) => ({ ...d, stopText: "1.0790" }));
      else a.getState().discard("19-nov");
      await Promise.resolve();
      expect(a.getState().conflicts["19-nov"]).toBeUndefined();
      const reopened = (await tab()).getState().drafts["19-nov"];
      // A discard made on B's copy (seen by A) is the user's choice; an edit builds on it.
      expect(reopened).toEqual(action === "edit" ? expect.objectContaining({ executionStars: 5, stopText: "1.0790" }) : undefined);
    });
  });

  it("'Use the other tab's' takes the stored copy and writes nothing over it", async () => {
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]! }, queue: ["19-nov"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const a = await tab();
    const b = await tab();
    b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 }));
    a.getState().change("19-nov", (d) => ({ ...d, executionStars: 1 }));
    await Promise.resolve();
    a.getState().useTheirs("19-nov");
    expect(a.getState().drafts["19-nov"]?.executionStars).toBe(5);
    expect((await tab()).getState().drafts["19-nov"]?.executionStars).toBe(5);
  });

  it("a grade saved in a stale tab still clears the trade's draft", async () => {
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]! }, queue: ["19-nov"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const a = await tab();
    const b = await tab();
    b.getState().change("19-nov", (d) => ({ ...d, executionStars: 5 }));
    a.getState().gradeSample(NOW);
    await Promise.resolve();
    expect(a.getState().conflicts["19-nov"]).toBeUndefined();
  });

  it("a revision for the body still stored is written", async () => {
    const tab = async () => {
      const g = createGrading({ ...LAB_SOURCE, trades: { "19-nov": LAB_SOURCE.trades["19-nov"]! }, queue: ["19-nov"] }, opts);
      await g.persist!.rehydrate();
      return g;
    };
    const a = await tab();
    a.getState().change("19-nov", (d) => ({ ...d, executionStars: 3 }));
    a.getState().setDraftRev("19-nov", 9);
    const reopened = await tab();
    expect(reopened.getState().drafts["19-nov"]?.executionStars).toBe(3);
    expect(reopened.getState().draftRevs["19-nov"]).toBe(9);
    // After a reload, a revision-only change is still written for the body it read.
    reopened.getState().setDraftRev("19-nov", 11);
    expect((await tab()).getState().draftRevs["19-nov"]).toBe(11);
  });

  it.each(["useTheirs", "keepMine"] as const)("persists only the chosen draft after %s when the other device finished", async (choice) => {
    const slug = "19-nov";
    const src = { ...LAB_SOURCE, queue: [slug] };
    const store = createGrading(src, opts);
    await store.persist!.rehydrate();
    store.getState().gradeSample(NOW);
    const before = structuredClone(store.getState().saved[slug]!.snapshot);
    expect(before).not.toBeNull();
    const mine = { ...newDraft(src, slug), executionStars: 2, emotion: "Tired" as const };
    store.getState().change(slug, () => mine);
    store.getState().setDraftRev(slug, 7);
    store.getState().setConflict(slug, { rev: 0, theirs: null });
    store.getState()[choice](slug);
    expect(store.getState().saved[slug]!.snapshot).toStrictEqual(before);
    expect(store.getState().conflicts).toEqual({});

    const reload = createGrading(src, opts);
    await reload.persist!.rehydrate();
    reload.getState().syncFromServer({});
    expect(reload.getState().saved).toEqual({});
    expect(reload.getState().drafts).toEqual(choice === "keepMine" ? { [slug]: mine } : {});
    expect(reload.getState().draftRevs).toEqual(choice === "keepMine" ? { [slug]: 0 } : {});
    expect(reload.getState().hideResults).toBe(true);
    expect(reload.getState().revealed).toEqual({});
  });

  it("keeps the saved GradeSnapshot deeply equal across keepMine, useTheirs, and discard/saved-won", () => {
    const slug = "19-nov";
    const g = createGrading(LAB_SOURCE);
    g.getState().markAllMet(slug);
    const model = LAB_SOURCE.models.find((m) => m.id === g.getState().draft(slug).modelId)!;
    const needed = LAB_SOURCE.library
      .filter((c) => c.required && (c.models.length === 0 || c.models.includes(model.id)))
      .map((c) => c.tags.find((t) => t.models.length === 0 || t.models.includes(model.id))!.id);
    g.getState().change(slug, (d) => ({ ...d, tagIds: needed }));
    expect(g.getState().save(slug, NOW)).toEqual([]);

    const savedBefore = structuredClone(g.getState().saved[slug]!.snapshot);
    expect(savedBefore).not.toBeNull();

    const mineDraft = { ...newDraft(LAB_SOURCE, slug), emotion: "Tired" as const };
    const theirsDraft = { ...newDraft(LAB_SOURCE, slug), emotion: "Calm" as const };

    // 1) Resolve via Keep this one (`keepMine`)
    g.getState().change(slug, () => mineDraft);
    g.getState().setConflict(slug, { rev: 3, theirs: theirsDraft });
    g.getState().keepMine(slug);
    expect(g.getState().conflicts[slug]).toBeUndefined();
    expect(g.getState().saved[slug]!.snapshot).toEqual(savedBefore);

    // 2) Resolve via Use the other device's (`useTheirs` with theirs present)
    g.getState().setConflict(slug, { rev: 4, theirs: theirsDraft });
    g.getState().useTheirs(slug);
    expect(g.getState().conflicts[slug]).toBeUndefined();
    expect(g.getState().saved[slug]!.snapshot).toEqual(savedBefore);

    // 3) Resolve via Drop this draft (`useTheirs` with theirs: null, letting saved grade win)
    g.getState().change(slug, () => mineDraft);
    g.getState().setConflict(slug, { rev: 5, theirs: null });
    g.getState().useTheirs(slug);
    expect(g.getState().conflicts[slug]).toBeUndefined();
    expect(g.getState().drafts[slug]).toBeUndefined();
    expect(g.getState().saved[slug]!.snapshot).toEqual(savedBefore);
  });
});
