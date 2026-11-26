import { describe, expect, it } from "vitest";
import {
  ACCOUNT_CATEGORIES,
  ACCOUNT_SIZES,
  blueprintProblems,
  categoryOfType,
  promotionDraft,
  SYSTEM_BLUEPRINTS,
  systemBlueprint,
  TYPICAL_VALUES_LABEL,
  type BlueprintRules,
} from "./blueprints";
import { bufferLeft, buffers, oneR } from "./buffers";
import { dailyLossFloor, DAILY_LOSS_FORM_DEFAULTS, maxLossFloor } from "./limits";

describe("oneR (D3: Risk per trade × the balance now)", () => {
  it("is Risk per trade % of the balance", () => {
    expect(oneR(1, 100_000)).toBe(1_000);
    expect(oneR(0.5, 98_000)).toBe(490);
  });
  it("is null with Risk per trade off or no balance", () => {
    expect(oneR(null, 100_000)).toBeNull();
    expect(oneR(0, 100_000)).toBeNull();
    expect(oneR(1, 0)).toBeNull();
    expect(oneR(1, NaN)).toBeNull();
  });
});

describe("bufferLeft", () => {
  const floor = { status: "ok" as const, floor: 95_000 };
  it("is equity minus the floor, in money and R", () => {
    expect(bufferLeft(floor, 100_000, 1_000)).toEqual({ status: "ok", money: 5_000, r: 5, hit: false });
  });
  it("is 0 and hit exactly on the floor (Q85) and below it", () => {
    expect(bufferLeft(floor, 95_000, 1_000)).toEqual({ status: "ok", money: 0, r: 0, hit: true });
    expect(bufferLeft(floor, 94_000, 1_000)).toEqual({ status: "ok", money: 0, r: 0, hit: true });
    expect(bufferLeft(floor, 95_000.004, 1_000)).toMatchObject({ hit: true });
  });
  it("leaves R out with no 1R", () => {
    expect(bufferLeft(floor, 96_000, null)).toEqual({ status: "ok", money: 1_000, r: null, hit: false });
  });
  it("says why when the floor or equity isn't known", () => {
    expect(bufferLeft({ status: "needs-equity" }, 100_000, 1_000)).toEqual({ status: "needs-equity" });
    expect(bufferLeft({ status: "limit-above-base" }, 100_000, 1_000)).toEqual({ status: "limit-above-base" });
    expect(bufferLeft(floor, null, 1_000)).toEqual({ status: "unknown" });
  });
});

describe("buffers on a typical 100k challenge before any trade", () => {
  const b = systemBlueprint("prop_challenge").rules;
  const base = 100_000;
  const daily = dailyLossFloor({ basis: b.dailyLoss!.basis, limit: b.dailyLoss!.limit, baseBalance: base, dayStartBalance: base });
  const max = maxLossFloor({ kind: "static", limit: b.maxLoss!.limit, baseBalance: base });
  it("gives $5,000 / 5R daily and $10,000 / 10R max at 1% risk", () => {
    const out = buffers({ dailyFloor: daily, maxFloor: max, equity: base, maxRiskPct: 1, balance: base });
    expect(out).toEqual({
      daily: { status: "ok", money: 5_000, r: 5, hit: false },
      max: { status: "ok", money: 10_000, r: 10, hit: false },
      oneR: 1_000,
      today: { money: 5_000, r: 5, binding: "daily" },
    });
  });
  it("today is the max buffer when the max floor is nearer than the daily one", () => {
    // The day started at 96k: the daily floor is 91k (2k left at 93k), the max floor 90k (3k left), so daily binds.
    const d96 = dailyLossFloor({ basis: "start_of_day_balance", limit: { kind: "pct", pct: 5 }, baseBalance: base, dayStartBalance: 96_000 });
    const near = buffers({ dailyFloor: d96, maxFloor: max, equity: 93_000, maxRiskPct: 1, balance: 93_000 });
    expect(near.daily).toMatchObject({ money: 2_000 });
    expect(near.max).toMatchObject({ money: 3_000 });
    expect(near.today).toEqual({ money: 2_000, r: 2_000 / 930, binding: "daily" });
    // The day started at 92k: the daily floor is 87k (4k left at 91k), but the max floor 90k leaves only 1k.
    const d92 = dailyLossFloor({ basis: "start_of_day_balance", limit: { kind: "pct", pct: 5 }, baseBalance: base, dayStartBalance: 92_000 });
    const nearMax = buffers({ dailyFloor: d92, maxFloor: max, equity: 91_000, maxRiskPct: 1, balance: 91_000 });
    expect(nearMax.daily).toMatchObject({ money: 4_000 });
    expect(nearMax.today).toEqual({ money: 1_000, r: 1_000 / 910, binding: "max" });
  });
  it("today is unknown while a limit can't be placed, and the one limit when there is only one", () => {
    expect(buffers({ dailyFloor: { status: "needs-equity" }, maxFloor: max, equity: base, maxRiskPct: 1, balance: base }).today).toBeNull();
    expect(buffers({ dailyFloor: null, maxFloor: max, equity: base, maxRiskPct: null, balance: base }).today).toEqual({ money: 10_000, r: null, binding: "max" });
    expect(buffers({ dailyFloor: null, maxFloor: null, equity: base, maxRiskPct: 1, balance: base }).today).toBeNull();
  });
  it("shows money only with Risk per trade off, and nothing for a limit the account doesn't have", () => {
    const out = buffers({ dailyFloor: daily, maxFloor: null, equity: base, maxRiskPct: null, balance: base });
    expect(out.daily).toEqual({ status: "ok", money: 5_000, r: null, hit: false });
    expect(out.max).toBeNull();
    expect(out.oneR).toBeNull();
    expect(out.today).toEqual({ money: 5_000, r: null, binding: "daily" });
  });
});

describe("system blueprints (Q-A, D1)", () => {
  it("are the five categories, each valid", () => {
    expect(SYSTEM_BLUEPRINTS.map((b) => b.key)).toEqual(["prop_challenge", "prop_funded", "personal", "demo", "backtest"]);
    for (const b of SYSTEM_BLUEPRINTS) expect(blueprintProblems(b.rules), b.key).toEqual([]);
    for (const b of SYSTEM_BLUEPRINTS) expect(ACCOUNT_CATEGORIES).toContain(b.category);
  });
  it("prop challenge has Q-A's typical values", () => {
    const b = systemBlueprint("prop_challenge");
    expect(b.typical).toBe(true);
    expect(b.rules).toEqual({
      dailyLoss: { limit: { kind: "pct", pct: 5 }, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "Europe/Prague" },
      maxLoss: { limit: { kind: "pct", pct: 10 }, kind: "static" },
      profitTarget: { kind: "pct", pct: 10 },
      minTradingDays: 4,
    });
    expect(b.rules.dailyLoss!.resetZone).toBe(DAILY_LOSS_FORM_DEFAULTS.resetZone);
  });
  it("prop funded has the same loss limits, no target and no minimum days (D1)", () => {
    const f = systemBlueprint("prop_funded");
    const c = systemBlueprint("prop_challenge");
    expect(f.typical).toBe(true);
    expect(f.rules.dailyLoss).toEqual(c.rules.dailyLoss);
    expect(f.rules.maxLoss).toEqual(c.rules.maxLoss);
    expect(f.rules.profitTarget).toBeUndefined();
    expect(f.rules.minTradingDays).toBeUndefined();
  });
  it("personal, demo and backtest have no firm rules and aren't labelled typical", () => {
    for (const k of ["personal", "demo", "backtest"] as const) {
      expect(systemBlueprint(k).rules).toEqual({});
      expect(systemBlueprint(k).typical).toBe(false);
    }
  });
  it("names no firm", () => {
    expect(JSON.stringify(SYSTEM_BLUEPRINTS.map(({ label, description }) => ({ label, description })))).not.toMatch(/ftmo|fundednext|the5ers|topstep/i);
    expect(TYPICAL_VALUES_LABEL).toBe("Typical values — check your firm's terms");
  });
  it("offers the five sizes", () => {
    expect(ACCOUNT_SIZES).toEqual([10_000, 25_000, 50_000, 100_000, 200_000]);
  });
});

const daily = (patch: Partial<NonNullable<BlueprintRules["dailyLoss"]>>): BlueprintRules => ({
  dailyLoss: { limit: { kind: "pct", pct: 5 }, basis: "start_of_day_balance", resetTime: "00:00", resetZone: "UTC", ...patch },
});

describe("blueprintProblems (the account form's limits and words)", () => {
  it.each<[BlueprintRules, string]>([
    [daily({ limit: { kind: "pct", pct: 0 } }), "Daily loss must be more than 0."],
    [daily({ limit: { kind: "pct", pct: 100.5 } }), "Daily loss can't be more than 100%."],
    [daily({ limit: { kind: "pct", pct: 4.999 } }), "Daily loss can have at most 2 decimal places."],
    [daily({ basis: "yesterday" as never }), "Daily loss: unknown basis."],
    [daily({ resetTime: "24:00" }), "Enter a reset time."],
    [daily({ resetZone: "Mars/Base" }), "Choose a time zone."],
    [{ maxLoss: { limit: { kind: "amount", amount: 0 }, kind: "static" } }, "Max loss must be more than 0."],
    [{ maxLoss: { limit: { kind: "amount", amount: 1e15 }, kind: "static" } }, "Max loss is too large."],
    [{ maxLoss: { limit: { kind: "bps" as never, amount: 1 } as never, kind: "static" } }, "Max loss: unknown limit."],
    [{ maxLoss: { limit: { kind: "pct", pct: 10 }, kind: "trailing" } }, "A trailing max loss needs what it trails: highest balance or highest equity."],
    [{ maxLoss: { limit: { kind: "pct", pct: 10 }, kind: "static", trailingBase: "highest_balance" } }, "A static max loss doesn't trail."],
    [{ maxLoss: { limit: { kind: "pct", pct: 10 }, kind: "rolling" as never } }, "Max loss: unknown kind."],
    [{ maxLoss: { limit: { kind: "pct", pct: 10 }, kind: "trailing", trailingBase: "lowest" as never } }, "Max loss: unknown trailing base."],
    [{ profitTarget: { kind: "pct", pct: 101 } }, "Profit target can't be more than 100%."],
    [{ minTradingDays: 0 }, "Minimum trading days must be a whole number, 1 or more."],
    [{ minTradingDays: 2.5 }, "Minimum trading days must be a whole number, 1 or more."],
  ])("refuses %j", (rules, message) => {
    expect(blueprintProblems(rules)).toEqual([message]);
  });
  it("accepts Postgres's HH:MM:00 reset time and a large day count", () => {
    expect(blueprintProblems(daily({ resetTime: "00:00:00" }))).toEqual([]);
    expect(blueprintProblems({ minTradingDays: 400 })).toEqual([]);
  });
});

describe("categoryOfType (0017 backfill)", () => {
  it("maps the seeded types, keeps any backtest a backtest, and calls anything else custom", () => {
    const cases: [string, boolean, string][] = [
      ["Evaluation", false, "prop_challenge"],
      ["Funded", false, "prop_funded"],
      ["Personal", false, "personal"],
      ["Demo", false, "demo"],
      ["Backtest", true, "backtest"],
      [" evaluation ", false, "prop_challenge"],
      ["Swing", false, "custom"],
      ["Challenge (renamed Evaluation)", false, "custom"],
      ["My replays", true, "backtest"],
      ["Backtest", false, "custom"],
    ];
    for (const [name, isBacktest, category] of cases) expect(categoryOfType({ name, isBacktest }), name).toBe(category);
  });
});

describe("promotionDraft (D2, D1)", () => {
  const challenge = systemBlueprint("prop_challenge").rules;
  it("Phase 1 → Phase 2 keeps the challenge and its rules", () => {
    expect(promotionDraft({ name: "100k Challenge · Phase 1", category: "prop_challenge", rules: challenge })).toEqual({
      name: "100k Challenge · Phase 2",
      category: "prop_challenge",
      rules: challenge,
    });
    expect(promotionDraft({ name: "100k phase1", category: "prop_challenge", rules: challenge }).name).toBe("100k Phase 2");
  });
  it("Phase 2 → Funded keeps only the loss limits (D1)", () => {
    const funded = promotionDraft({ name: "100k Challenge · Phase 2", category: "prop_challenge", rules: challenge });
    expect(funded.name).toBe("100k Challenge · Funded");
    expect(funded.category).toBe("prop_funded");
    expect(funded.rules).toEqual(systemBlueprint("prop_funded").rules);
    expect(funded.rules).toEqual({ dailyLoss: challenge.dailyLoss, maxLoss: challenge.maxLoss });
  });
  it("Phase 2 of a custom type keeps its category and rules", () => {
    expect(promotionDraft({ name: "Phase 2 swing", category: "custom", rules: challenge })).toEqual({ name: "Funded swing", category: "custom", rules: challenge });
  });
  it("leaves Phase 1.5 and Phase 12 alone", () => {
    expect(promotionDraft({ name: "Plan Phase 1.5", category: "custom", rules: {} }).name).toBe("Plan Phase 1.5 · Next");
    expect(promotionDraft({ name: "Phase 12", category: "custom", rules: {} }).name).toBe("Phase 12 · Next");
  });
  it("any other name gets · Next, then · Next 2, and keeps its category", () => {
    const once = promotionDraft({ name: "Swing 50k ", category: "custom", rules: {} });
    expect(once).toEqual({ name: "Swing 50k · Next", category: "custom", rules: {} });
    expect(promotionDraft({ ...once, rules: {} }).name).toBe("Swing 50k · Next 2");
    expect(promotionDraft({ name: "Swing 50k · Next 2", category: "custom", rules: {} }).name).toBe("Swing 50k · Next 3");
    expect(promotionDraft({ name: "100k Challenge", category: "prop_challenge", rules: challenge })).toEqual({ name: "100k Challenge · Next", category: "prop_challenge", rules: challenge });
  });
  it("stays within the 80-character name limit, cutting the start", () => {
    const long = "x".repeat(78);
    expect(promotionDraft({ name: long, category: "custom", rules: {} }).name).toBe(`${"x".repeat(73)} · Next`);
    const phase = `${"y".repeat(73)} Phase 2`;
    const p = promotionDraft({ name: phase, category: "prop_challenge", rules: challenge }).name;
    expect(p.length).toBeLessThanOrEqual(80);
    expect(p.endsWith("Funded")).toBe(true);
  });
});
