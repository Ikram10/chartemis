import { describe, expect, it } from "vitest";
import type { GradeSnapshot } from "../models/snapshot";
import { templateInstrument, TRADING_TEMPLATE_LONDON_NY } from "../templates/trading";
import { deriveEntry } from "../trade/entry";
import { adherenceDrift, cohorts, currentCohort, sequenceCurve, sequenceOrder } from "./cohorts";
import { presentRuleHash, ruleHash, ruleStructure, sha256Hex } from "./hash";
import { snapshotOf } from "../models/snapshot";
import { MODEL_TEMPLATES } from "../templates/models";
import type { TradingModel } from "../models/types";
import { FALLBACK_LOTS, MIN_LOTS, NOTIONAL_BALANCE, quickEntryForm, type QuickEntryRow } from "./quick-entry";

type Snap = GradeSnapshot;
type Rule = Snap["groups"][number]["rules"][number];

const rule = (id: string, over: Partial<Rule> = {}): Rule => ({
  id,
  text: `Rule ${id}`,
  kind: "check",
  appliesTo: "always",
  mistakeTag: null,
  result: "met",
  ...over,
});

const snap = (over: Partial<Snap> = {}): Snap => ({
  schema: 1,
  gradedAt: "2026-12-01T10:00:00.000Z",
  outcome: "winner",
  discretionary: false,
  model: { id: "m1", name: "SLQ", passMark: 4 },
  groups: [
    { id: "g1", title: "I", graded: true, rules: [rule("r1"), rule("r2", { kind: "hard" })] },
    { id: "g2", title: "II", graded: true, rules: [rule("r3", { appliesTo: "winner" })] },
  ],
  score: { basis: "sections", passed: 2, total: 2 },
  verdict: "within",
  riskCapPct: 1,
  riskPct: 1,
  r: 1,
  ...over,
} as Snap);

describe("sha256Hex", () => {
  it("matches the FIPS 180-4 test vectors", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq")).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });

  it("hashes UTF-8 as Node does (2-, 3- and 4-byte characters, lone surrogates as U+FFFD)", () => {
    // Reference values from node:crypto over Buffer.from(text, "utf8").
    expect(sha256Hex("£ é")).toBe("3dd984ed39051bab9a2f36a519d1ecdf43faee6d439943e169f913b3bef9bbd3");
    expect(sha256Hex("€ ✓ 日本")).toBe("41765a43d5c969b21e75dd38fc77e1dd83006baa86d0db039de805417ef7969a");
    expect(sha256Hex("🏹 arrow")).toBe("ff826b1a4a4fae634da9bc5a5c8f64ff50868d3ed5d2e0a604cccd53473ef71d");
    expect(sha256Hex("a\ud800b")).toBe("05087813392efc16fe8ff448920c6328e53af865df39419436659d9ffda90f7b");
    expect(sha256Hex("\udc00")).toBe("83d544ccc223c057d2bf80d3f2a32982c32c3c0db8e2674820da5064783fb097");
  });
});

describe("ruleHash (Q177)", () => {
  const base = snap();
  const h = ruleHash(base);

  it("is 16 hex characters and stable", () => {
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(ruleHash(snap())).toBe(h);
  });

  it("ignores text, results, reasons, tags, the model name and order", () => {
    const reworded = snap({
      model: { id: "m1", name: "Renamed", passMark: 4 },
      groups: [
        { id: "g2", title: "Two", graded: true, rules: [rule("r3", { appliesTo: "winner", text: "Reworded", result: "missed", reason: "x" })] },
        {
          id: "g1",
          title: "One",
          graded: true,
          rules: [rule("r2", { kind: "hard", mistakeTag: { id: "t", value: "tag" } }), rule("r1", { result: "na" })],
        },
      ],
    });
    expect(ruleHash(reworded)).toBe(h);
  });

  it("ignores JSON key order", () => {
    const shuffled = JSON.parse(JSON.stringify(base), (_k, v) =>
      v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v,
    ) as Snap;
    expect(ruleHash(shuffled)).toBe(h);
  });

  it.each<[string, Snap]>([
    ["a rule added", snap({ groups: [...base.groups, { id: "g3", title: "III", graded: false, rules: [rule("r4")] }] })],
    ["a rule archived", snap({ groups: [base.groups[0]!, { ...base.groups[1]!, rules: [] }] })],
    [
      "a rule moved to another group",
      snap({ groups: [{ ...base.groups[0]!, rules: [rule("r1")] }, { ...base.groups[1]!, rules: [rule("r3", { appliesTo: "winner" }), rule("r2", { kind: "hard" })] }] }),
    ],
    ["a kind changed", snap({ groups: [{ ...base.groups[0]!, rules: [rule("r1"), rule("r2")] }, base.groups[1]!] })],
    ["applies-to changed", snap({ groups: [base.groups[0]!, { ...base.groups[1]!, rules: [rule("r3")] }] })],
    ["a graded flag changed", snap({ groups: [base.groups[0]!, { ...base.groups[1]!, graded: false }] })],
    ["the pass mark changed", snap({ model: { id: "m1", name: "SLQ", passMark: 3 } })],
    ["another model", snap({ model: { id: "m2", name: "SLQ", passMark: 4 } })],
  ])("changes when %s", (_name, changed) => {
    expect(ruleHash(changed)).not.toBe(h);
  });

  it("names its structure in a versioned canonical text", () => {
    expect(ruleStructure(base)).toBe('["rule_hash/2","m1",4,[["g1",1,[["r1","check","always"],["r2","hard","always"]]],["g2",1,[["r3","check","winner"]]]]]');
  });

  it("Q184: Info rules, Mistakes tags and an ungraded group with no scored rule don't count", () => {
    const withInfo = snap({
      groups: [
        { ...base.groups[0]!, rules: [...base.groups[0]!.rules, rule("i1", { kind: "info", result: "na" })] },
        { ...base.groups[1]!, rules: [rule("r3", { appliesTo: "winner", mistakeTag: { id: "t", value: "late entry" } })] },
        { id: "g9", title: "Notes", graded: false, rules: [rule("i2", { kind: "info", result: "na" })] },
      ],
    });
    expect(ruleHash(withInfo)).toBe(h);
    // An Info rule turned into a Check counts.
    const promoted = snap({ groups: [...withInfo.groups.slice(0, 2), { id: "g9", title: "Notes", graded: false, rules: [rule("i2")] }] });
    expect(ruleHash(promoted)).not.toBe(h);
  });

  it("keeps an ungraded group's hard rule (it still makes a Rule break)", () => {
    const extra = snap({ groups: [...base.groups, { id: "g9", title: "Hard", graded: false, rules: [rule("h1", { kind: "hard" })] }] });
    expect(ruleHash(extra)).not.toBe(h);
  });

  it("refuses a rebuilt snapshot with no pass mark", () => {
    expect(() => ruleHash({ model: { id: "m1" } as Snap["model"], groups: base.groups })).toThrow(TypeError);
  });
});

describe("presentRuleHash (Q193)", () => {
  const graded = (model: TradingModel) =>
    ruleHash(
      snapshotOf({
        model,
        results: {},
        outcome: "loser",
        discretionary: false,
        gradedAt: "2026-12-04T10:00:00.000Z",
        riskCapPct: 1,
        riskPct: 1,
        r: -1,
        tagValue: () => "tag",
      }),
    );

  it("equals the hash a grade saved on the present rules gets, for every template", () => {
    for (const t of MODEL_TEMPLATES) {
      const model = { ...t, id: `user-${t.key}` } as TradingModel;
      expect(presentRuleHash(model)).toBe(graded(model));
    }
  });

  it("leaves out archived rules and groups as grading does, and Info rules as the hash does", () => {
    const base = MODEL_TEMPLATES[0]! as TradingModel;
    const [g0, ...rest] = base.groups;
    const edited: TradingModel = {
      ...base,
      groups: [
        { ...g0!, rules: [...g0!.rules.map((r, i) => (i === 0 ? { ...r, archived: true } : r)), { ...g0!.rules[0]!, id: "new-info", kind: "info", archived: false }] },
        ...rest,
        { ...g0!, id: "gone", archived: true },
        { ...g0!, id: "plain", graded: false, rules: [{ ...g0!.rules[0]!, id: "only-info", kind: "info", archived: false }] },
      ],
    };
    expect(presentRuleHash(edited)).toBe(graded(edited));
    expect(presentRuleHash(edited)).not.toBe(presentRuleHash(base));
  });
});

describe("cohorts", () => {
  const v1 = snap();
  const v2 = snap({ model: { id: "m1", name: "SLQ", passMark: 3 } });
  const trades = [
    { id: "a", snapshot: { ...v1, gradedAt: "2026-11-02T09:00:00.000Z" } },
    { id: "b", snapshot: null },
    { id: "c", snapshot: { ...v2, gradedAt: "2026-11-20T09:00:00.000Z" } },
    { id: "d", snapshot: { ...v1, gradedAt: "2026-11-01T09:00:00.000Z" } },
  ];

  it("groups by model and rule_hash, oldest first; ungraded trades never join one", () => {
    const all = cohorts(trades);
    expect(all.cohorts.map((c) => c.trades.map((t) => t.id))).toEqual([["a", "d"], ["c"]]);
    expect(all.cohorts[0]).toMatchObject({ modelId: "m1", firstGradedAt: "2026-11-01T09:00:00.000Z", lastGradedAt: "2026-11-02T09:00:00.000Z" });
    expect(all.cohorts[0]!.key).toBe(`m1:${ruleHash(v1)}`);
    expect(all.notGraded.map((t) => t.id)).toEqual(["b"]);
    expect(all.discretionary).toEqual([]);
  });

  it("Q186: discretionary grades sit apart, never in a cohort", () => {
    const all = cohorts([...trades, { id: "e", snapshot: { ...v1, discretionary: true } }]);
    expect(all.discretionary.map((t) => t.id)).toEqual(["e"]);
    expect(all.cohorts.flatMap((c) => c.trades.map((t) => t.id))).not.toContain("e");
  });

  it("compares grade times as instants, not text (fractions, +00:00)", () => {
    const mixed = [
      { id: "x", snapshot: { ...v1, gradedAt: "2026-12-01T10:00:00.500Z" } },
      { id: "y", snapshot: { ...v1, gradedAt: "2026-12-01T10:00:00Z" } },
      { id: "z", snapshot: { ...v1, gradedAt: "2026-12-01T11:00:00+00:00" } },
    ];
    expect(cohorts(mixed).cohorts[0]).toMatchObject({ firstGradedAt: "2026-12-01T10:00:00Z", lastGradedAt: "2026-12-01T11:00:00+00:00" });
  });

  it("the current cohort is the one graded most recently", () => {
    expect(currentCohort(cohorts(trades), "m1")?.trades.map((t) => t.id)).toEqual(["c"]);
    expect(currentCohort(cohorts(trades), "m2")).toBeNull();
  });
});

describe("sequenceCurve", () => {
  const t = (id: string, openedAt: string, closedAt: string, r: number | null) => ({ id, openedAt, closedAt, r });

  it("guardrail 2: opened, then closed, then id, so equal times never reorder", () => {
    const at = "2026-03-02T08:00:00.000Z";
    const later = "2026-03-02T09:00:00.000Z";
    const order = sequenceOrder([t("b", at, at, 1), t("c", at, later, 1), t("a", at, at, 1), t("z", "2026-03-01T08:00:00.000Z", at, 1)]);
    expect(order.map((x) => x.id)).toEqual(["z", "a", "b", "c"]);
  });

  it("cumulative R, drawdown from the highest point, no-R trades left out and counted (hand calculated)", () => {
    // +2, −1, −1.5, no R, +3, −0.5 → cum 2, 1, −0.5, 2.5, 2; peak 2 then 2.5; drawdowns 0, −1, −2.5, 0, −0.5.
    const rs = [2, -1, -1.5, null, 3, -0.5];
    const c = sequenceCurve(rs.map((r, i) => t(`t${i}`, `2026-03-0${i + 1}T08:00:00.000Z`, `2026-03-0${i + 1}T09:00:00.000Z`, r)));
    expect(c.points.map((p) => [p.n, p.cumR, p.drawdownR])).toEqual([
      [1, 2, 0],
      [2, 1, -1],
      [3, -0.5, -2.5],
      [4, 2.5, 0],
      [5, 2, -0.5],
    ]);
    expect(c).toMatchObject({ withR: 5, withoutR: 1, maxDrawdownR: -2.5, totalR: 2 });
  });

  it("friction comes off each trade with R (Q178)", () => {
    const c = sequenceCurve([t("a", "2026-03-01T08:00:00Z", "2026-03-01T09:00:00Z", 1), t("b", "2026-03-02T08:00:00Z", "2026-03-02T09:00:00Z", -1)], 0.1);
    expect(c.points.map((p) => p.r)).toEqual([0.9, -1.1]);
    expect(c.totalR).toBeCloseTo(-0.2, 12);
    expect(c.maxDrawdownR).toBeCloseTo(-1.1, 12);
  });

  it("a curve that only falls starts its drawdown at 0 before #1", () => {
    expect(sequenceCurve([t("a", "2026-03-01T08:00:00Z", "2026-03-01T09:00:00Z", -1)]).maxDrawdownR).toBe(-1);
  });

  it("refuses negative or non-finite friction, and a bad time", () => {
    expect(() => sequenceCurve([], -0.1)).toThrow(RangeError);
    expect(() => sequenceCurve([], Number.NaN)).toThrow(RangeError);
    expect(() => sequenceCurve([t("a", "nope", "2026-03-01T09:00:00Z", 1), t("b", "2026-03-01T08:00:00Z", "2026-03-01T09:00:00Z", 1)])).toThrow(RangeError);
  });
});

describe("adherenceDrift", () => {
  const graded = (r1: "met" | "missed", r2: "met" | "missed" | "na", r: number | null = 1, at = "2026-12-01T10:00:00.000Z") =>
    ({ snapshot: { gradedAt: at, r, discretionary: false, groups: [{ id: "g", title: "G", graded: true, rules: [rule("A", { result: r1, text: "Rule A" }), rule("B", { result: r2, text: "Rule B" })] }] } });

  // Live: A met 8 of 10 (80%), B met 5 of 10 (50%); one live trade with no R is left out.
  const live = [
    ...Array.from({ length: 10 }, (_, i) => graded(i < 8 ? "met" : "missed", i < 5 ? "met" : "missed")),
    graded("missed", "missed", null),
  ];
  // Backtest: A met 19 of 20 (95%), B met 10 of 20 (50%).
  const backtest = Array.from({ length: 20 }, (_, i) => graded(i < 19 ? "met" : "missed", i < 10 ? "met" : "missed"));

  it("Δ = live − backtest in points over decided trades with R, sorted by |Δ| (hand calculated)", () => {
    const rows = adherenceDrift(live, backtest, new Set(["A", "B"]));
    expect(rows.map((r) => [r.ruleId, r.live.ratePct, r.backtest.ratePct, r.deltaPts])).toEqual([
      ["A", 80, 95, -15],
      ["B", 50, 50, 0],
    ]);
    expect(rows[0]).toMatchObject({ live: { met: 8, decided: 10 }, backtest: { met: 19, decided: 20 }, lowSample: false, retired: false });
  });

  it("greys under 10 decided on either side, shows — for a rule on one side, marks retired rules", () => {
    const small = live.slice(0, 9);
    const onlyLive = [{ snapshot: { gradedAt: "2026-12-02T10:00:00.000Z", r: 1, discretionary: false, groups: [{ id: "g", title: "G", graded: true, rules: [rule("C", { text: "Rule C" })] }] } }];
    const rows = adherenceDrift([...small, ...onlyLive], backtest, new Set(["A", "C"]));
    expect(rows.find((r) => r.ruleId === "A")).toMatchObject({ lowSample: true, retired: false });
    expect(rows.find((r) => r.ruleId === "B")).toMatchObject({ retired: true });
    const c = rows.find((r) => r.ruleId === "C")!;
    expect(c).toMatchObject({ deltaPts: null, backtest: { decided: 0, ratePct: null } });
    expect(rows[rows.length - 1]!.ruleId).toBe("C");
  });

  it("Q186: leaves out discretionary grades", () => {
    const disc = Array.from({ length: 5 }, () => ({ snapshot: { ...graded("missed", "missed").snapshot, discretionary: true } }));
    expect(adherenceDrift([...live, ...disc], backtest, new Set(["A", "B"]))[0]).toMatchObject({ live: { met: 8, decided: 10 } });
  });

  it("names a rule by its text as last graded on either side (Q-D)", () => {
    const old = { snapshot: { ...graded("met", "met").snapshot, gradedAt: "2026-01-01T00:00:00.000Z" } };
    const renamed = {
      snapshot: { gradedAt: "2026-12-03T00:00:00.000Z", r: 1, discretionary: false, groups: [{ id: "g", title: "G", graded: true, rules: [rule("A", { text: "Rule A, reworded" })] }] },
    };
    expect(adherenceDrift([old], [renamed], new Set(["A", "B"])).find((r) => r.ruleId === "A")!.text).toBe("Rule A, reworded");
  });
});

describe("quickEntryForm (guardrail 1, Q183)", () => {
  const EURUSD = templateInstrument("EURUSD");
  const USDCAD = templateInstrument("USDCAD");
  const ctx = { accountCurrency: "USD", settings: TRADING_TEMPLATE_LONDON_NY };
  const row: QuickEntryRow = {
    openTime: "2026-03-03T08:15",
    closeTime: "2026-03-03T10:40",
    direction: "long",
    entry: 1.1,
    stop: 1.098,
    target: 1.104,
    exit: 1.104,
  };
  const session = { riskPct: 1, commissionPerLot: 5 };

  it("sizes on the account's balance and keeps R after costs (hand calculated)", () => {
    // 1% of 100,000 = $1,000; 20 pips × $10 = $200 per lot → 5.00 lots; $25 commission.
    // Gross 40 pips × $10 × 5 = $2,000; net $1,975; risk $1,000 → +1.975R.
    const q = quickEntryForm(row, session, { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 });
    expect(q.problem).toBeNull();
    expect(q.sizing).toMatchObject({ lots: 5, kind: "risk", balanceUsed: 100_000, commission: 25, aboveSessionRisk: false });
    expect(q.sizing!.riskPct).toBeCloseTo(1, 12);
    const d = deriveEntry(q.form!, ctx);
    expect(d.net).toBeCloseTo(1975, 6);
    expect(d.r).toMatchObject({ kind: "ok", r: expect.closeTo(1.975, 9) });
    expect(d.window).toBe("8 - 9am");
    expect(d.session).toBe("london");
  });

  it("splits partial exits by size and the costs cumulatively to the cent (V1.2 P1, hand calculated)", () => {
    // 5.00 lots: 50% at 1.102 (2.50 lots), the rest 2.50 at 1.104. $25 commission → 12.50 + 12.50.
    // Gross 20 pips × $10 × 2.5 + 40 × $10 × 2.5 = $500 + $1,000 = $1,500; net $1,475 → +1.475R.
    const q = quickEntryForm({ ...row, partials: [{ pct: 50, price: 1.102, time: "2026-03-03T09:30" }] }, session, { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 });
    expect(q.problem).toBeNull();
    const exits = q.form!.fills.slice(1);
    expect(exits.map((f) => [f.price, f.lots, f.commission])).toEqual([
      [1.102, 2.5, 12.5],
      [1.104, 2.5, 12.5],
    ]);
    const d = deriveEntry(q.form!, ctx);
    expect(d.net).toBeCloseTo(1475, 6);
    expect(d.r).toMatchObject({ kind: "ok", r: expect.closeTo(1.475, 9) });
  });

  it("rounds a partial down to the size step; the last exit takes the rest, and the cents add up", () => {
    // 5.00 lots: 33% = 1.65 lots, 33% = 1.65, rest 1.70. $25 split 8.25 / 8.25 / 8.50.
    const q = quickEntryForm(
      { ...row, partials: [{ pct: 33, price: 1.101, time: "2026-03-03T09:00" }, { pct: 33, price: 1.102, time: "2026-03-03T09:30" }] },
      session,
      { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 },
    );
    const exits = q.form!.fills.slice(1);
    expect(exits.map((f) => f.lots)).toEqual([1.65, 1.65, 1.7]);
    expect(exits.map((f) => f.commission)).toEqual([8.25, 8.25, 8.5]);
    expect(exits.reduce((t, f) => t + f.commission, 0)).toBeCloseTo(25, 9);
    expect(exits.reduce((t, f) => t + f.lots!, 0)).toBeCloseTo(5, 9);
  });

  it("refuses partials it can't place: no price, 100% or more, outside open–close, or too small to split", () => {
    const go = (partials: QuickEntryRow["partials"], balance = 100_000) => quickEntryForm({ ...row, partials }, session, { instrument: EURUSD, accountCurrency: "USD", balance }).problem;
    expect(go([{ pct: 50, price: null, time: "2026-03-03T09:30" }])).toBe("partials");
    expect(go([{ pct: 60, price: 1.102, time: "2026-03-03T09:00" }, { pct: 40, price: 1.103, time: "2026-03-03T09:30" }])).toBe("partials");
    expect(go([{ pct: 50, price: 1.102, time: "2026-03-03T11:00" }])).toBe("partials");
    expect(go([{ pct: 50, price: 1.102, time: "2026-03-03T08:00" }])).toBe("partials");
    // 1% of 1,000 on a 20-pip stop is 0.05 lot; 10% of it rounds down to 0.00.
    expect(go([{ pct: 10, price: 1.102, time: "2026-03-03T09:30" }], 1_000)).toBe("partials");
  });

  it("refuses a partial or a rest below the instrument's smallest size, even when it is a whole step (V1.2 P2-b)", () => {
    // A contract with a 1-unit step and a 5-unit minimum; the fallback sizes 5 units (no risk %).
    const big = { ...EURUSD, sizeStep: 1, minSize: 5 };
    const go = (pct: number) => quickEntryForm({ ...row, partials: [{ pct, price: 1.102, time: "2026-03-03T09:30" }] }, { ...session, riskPct: null }, { instrument: big, accountCurrency: "USD", balance: 100_000 });
    // 40% of 5 is 2 units: whole steps, but under the 5-unit minimum.
    expect(go(40).problem).toBe("partials");
  });

  it("leaves out a target on the loss side, so the trade still saves (no planned R)", () => {
    for (const target of [1.0985, 1.1]) {
      const q = quickEntryForm({ ...row, target }, session, { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 });
      expect(q.form!.target).toBeNull();
      expect(deriveEntry(q.form!, ctx).missing).toEqual([]);
    }
    const short = quickEntryForm({ ...row, direction: "short", stop: 1.102, target: 1.103, exit: 1.099 }, session, { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 });
    expect(short.form!.target).toBeNull();
    expect(deriveEntry(short.form!, ctx).missing).toEqual([]);
  });

  it("rounds lots down, so the risk never exceeds the session's risk %", () => {
    // 1% of 50,000 = $500; 17 pips × $10 = $170 per lot → 2.941… → 2.94 lots.
    const q = quickEntryForm({ ...row, stop: 1.0983 }, session, { instrument: EURUSD, accountCurrency: "USD", balance: 50_000 });
    expect(q.sizing).toMatchObject({ lots: 2.94, kind: "risk", commission: 14.7 });
  });

  it("falls back to a notional 10,000 with no balance, and to 1.00 lot with no risk %", () => {
    // 1% of 10,000 = $100; $200 per lot → 0.50 lots.
    expect(quickEntryForm(row, session, { instrument: EURUSD, accountCurrency: "USD", balance: null }).sizing).toMatchObject({
      lots: 0.5,
      kind: "notional",
      balanceUsed: NOTIONAL_BALANCE,
    });
    expect(quickEntryForm(row, session, { instrument: EURUSD, accountCurrency: "USD", balance: 0 }).sizing?.kind).toBe("notional");
    for (const riskPct of [null, 0]) {
      // 1.00 lot × 20 pips × $10 = $200 = 0.2% of 100,000; the cap check is the preview's.
      const sizing = quickEntryForm(row, { riskPct, commissionPerLot: 5 }, { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 }).sizing!;
      expect(sizing).toMatchObject({ lots: FALLBACK_LOTS, kind: "fixed", balanceUsed: 100_000, commission: 5, aboveSessionRisk: false });
      expect(sizing.riskPct).toBeCloseTo(0.2, 12);
    }
  });

  it("never sizes 0 lots: a stop too wide for 0.01 lot uses 0.01 and says so", () => {
    // 1% of 1,000 = $10; 200 pips × $10 = $2,000 per lot → 0.005 → 0.01 (minimum).
    const q = quickEntryForm({ ...row, stop: 1.08 }, session, { instrument: EURUSD, accountCurrency: "USD", balance: 1_000 });
    // Q185: 0.01 × 200 pips × $10 = $20 = 2% of 1,000, above the 1%: saved, with a warning.
    expect(q.problem).toBeNull();
    expect(q.sizing).toMatchObject({ lots: MIN_LOTS, kind: "minimum", aboveSessionRisk: true });
    expect(q.sizing!.riskPct).toBeCloseTo(2, 9);
  });

  it("prices a quote-divided pair at the entry rate, and a short with its sides reversed", () => {
    // USD/CAD at 1.40: $10 ÷ 1.40 = $7.142857 per pip per lot; 1% of 100,000 over 25 pips → 5.6 lots.
    const q = quickEntryForm(
      { ...row, direction: "short", entry: 1.4, stop: 1.4025, target: 1.395, exit: 1.395 },
      session,
      { instrument: USDCAD, accountCurrency: "USD", balance: 100_000 },
    );
    expect(q.sizing?.lots).toBe(5.6);
    expect(q.form!.fills.map((f) => f.side)).toEqual(["Sell", "Buy"]);
  });

  it("Q115: no sizing and no form with a pip value in another currency", () => {
    expect(quickEntryForm(row, session, { instrument: EURUSD, accountCurrency: "GBP", balance: 100_000 })).toEqual({ form: null, sizing: null, problem: "pip-value" });
  });

  it("refuses a stop on the profit side or at entry, missing prices and a negative cost", () => {
    const c = { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 };
    expect(quickEntryForm({ ...row, stop: 1.1 }, session, c).problem).toBe("stop");
    expect(quickEntryForm({ ...row, stop: 1.102 }, session, c).problem).toBe("stop");
    expect(quickEntryForm({ ...row, stop: null }, session, c).problem).toBe("stop");
    expect(quickEntryForm({ ...row, exit: null }, session, c).problem).toBe("prices");
    expect(quickEntryForm(row, { riskPct: 1, commissionPerLot: -1 }, c).problem).toBe("cost");
    // A stop core validateStop calls equal to entry is never sized (it would be ~2×10⁷ lots).
    expect(quickEntryForm({ ...row, stop: 1.1 - 5e-10 }, session, c).problem).toBe("stop");
  });

  it("refuses a close before the open and a time that doesn't read", () => {
    const c = { instrument: EURUSD, accountCurrency: "USD", balance: 100_000 };
    expect(quickEntryForm({ ...row, openTime: "2026-03-03T10:40", closeTime: "2026-03-03T08:15" }, session, c).problem).toBe("times");
    expect(quickEntryForm({ ...row, closeTime: "03/03/2026 10:40" }, session, c).problem).toBe("times");
    expect(quickEntryForm({ ...row, closeTime: row.openTime }, session, c).problem).toBeNull();
  });
});
