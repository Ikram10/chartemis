import { describe, expect, it } from "vitest";
import { isEmptyFilter } from "@chartemis/core";
import { asksForFilters, buildFilterSpec, carriedQuery, chipLabel, dateRangeFromParams, filterFromParams, keysFromParams, paramsFromKeys, paramsWithRange, tagIndexOf, type FilterSources } from "./filter-params";

const SRC: FilterSources = {
  symbols: ["EUR/USD", "USD/CAD"],
  models: [{ id: "m1", name: "SLQ" }],
  tagCategories: [{ id: "c1", label: "Mistakes", tags: [{ id: "t1", value: "market chased" }] }],
  sessions: ["London"],
  windows: ["8 - 9am"],
};
const spec = buildFilterSpec(SRC);

describe("filter params", () => {
  it("round-trips panel keys through the URL, keeping other params", () => {
    const keys = ["symbol:EUR/USD", "side:Short", "tag:c1:Market chased", "model:No model", "session:Outside every session", "r ≥ 1.5", "disc:Leave out discretionary"];
    const params = paramsFromKeys(keys, spec, new URLSearchParams("range=this-month&view=day"));
    expect(params.toString()).toBe("range=this-month&view=day&symbol=EUR%2FUSD&side=short&r_min=1.5&tag=t1&session=%7Enone&model=%7Enone&disc=exclude");
    expect(keysFromParams(params, spec).sort()).toEqual([...keys].sort());
    expect(keys.map((k) => chipLabel(k, spec))).toEqual(["Symbol: EUR/USD", "Side: Short", "Mistakes: Market chased", "Model: No model", "Session: Outside every session", "R-multiple ≥ 1.5 R", "Discretionary: Leave out discretionary"]);
  });

  it("Insights (5E-ii): keys in the URL by insight key, chips by label, unknown keys dropped", () => {
    const keys = ["insight:trade:Closed in parts", "insight:day:Perfect day"];
    const params = paramsFromKeys(keys, spec);
    expect(params.toString()).toBe("insight=scale-out&insight=perfect-day");
    expect(keysFromParams(params, spec)).toEqual(keys);
    expect(keys.map((k) => chipLabel(k, spec))).toEqual(["On the trade: Closed in parts", "On the day: Perfect day"]);
    expect(filterFromParams(new URLSearchParams("insight=perfect-day&insight=nope")).insights).toEqual(["perfect-day"]);
  });

  it("drops unknown values and bad numbers", () => {
    expect(keysFromParams(new URLSearchParams("side=up&r_min=abc&r_max=0x10&tag=nope&symbol=EUR/USD"), spec)).toEqual(["symbol:EUR/USD"]);
  });

  it("builds the trade filter, with tag ids as category → values", () => {
    const f = filterFromParams(new URLSearchParams("side=short&result=win&has_r=yes&tag=t1&model=~none&session=~none&weekday=0&weekday=9&r_max=2&disc=only&graded=yes&graded=no"), tagIndexOf(SRC));
    expect(f.sides).toEqual(["short"]);
    expect(f.results).toEqual(["win"]);
    expect(f.hasR).toBe(true);
    expect(f.tags).toEqual({ c1: ["market chased"] });
    expect(f.models).toEqual([null]);
    expect(f.sessions).toEqual([null]);
    expect(f.weekdays).toEqual([0]);
    expect(f.r).toEqual({ min: undefined, max: 2 });
    expect(f.discretionary).toBe("only");
    expect(f.graded).toBeUndefined(); // both picked = no filter
    expect(filterFromParams({}).discretionary).toBe("include"); // the ledger counts every trade by default
    expect(filterFromParams({ symbol: Array.from({ length: 80 }, (_, i) => `S${i}`) }).symbols).toHaveLength(50);
  });
});

describe("filter keys never collide with your labels (ui-reviewer, 29 Nov)", () => {
  it("a tag category called Model with a tag SLQ is not the Model filter", () => {
    const s = buildFilterSpec({ ...SRC, models: [{ id: "m1", name: "SLQ" }], tagCategories: [{ id: "c9", label: "Model", tags: [{ id: "t9", value: "SLQ" }] }] });
    expect(paramsFromKeys(["tag:c9:SLQ"], s).toString()).toBe("tag=t9");
    expect(paramsFromKeys(["model:SLQ"], s).toString()).toBe("model=m1");
  });

  it("an hour range becomes the hours it covers; an impossible one matches none", () => {
    expect(filterFromParams({ hour_min: "7", hour_max: "9" }).hours).toEqual([7, 8, 9]);
    expect(filterFromParams({ hour_min: "10", hour_max: "8" }).hours).toEqual([-1]);
    expect(filterFromParams({}).hours).toEqual([]);
  });

  it("marks either-or groups single and keeps pick-one tag categories single", () => {
    const s = buildFilterSpec({ ...SRC, tagCategories: [{ id: "c1", label: "Trend", pickOne: true, tags: [] }] });
    const groups = s.flatMap((c) => c.groups);
    expect(groups.filter((g) => g.single).map((g) => g.id)).toEqual(["side", "has_r", "hold", "graded", "tag:c1", "disc", "rule_break", "hard_miss", "a_plus"]);
  });
});

describe("date range", () => {
  it("works the presets out against today", () => {
    expect(dateRangeFromParams({}, "2026-11-29")).toEqual({ preset: "all", label: "All time" });
    expect(dateRangeFromParams({ range: "this-month" }, "2026-11-29")).toMatchObject({ from: "2026-11-01", to: "2026-11-29" });
    expect(dateRangeFromParams({ range: "last-month" }, "2027-01-10")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(dateRangeFromParams({ range: "this-year" }, "2026-11-29")).toMatchObject({ from: "2026-01-01" });
    expect(dateRangeFromParams({}, "2026-11-29", "this-month").preset).toBe("this-month");
  });

  it("custom ranges are checked and put in order; nonsense falls back to all", () => {
    expect(dateRangeFromParams({ range: "custom", from: "2026-11-20", to: "2026-11-02" }, "2026-11-29")).toMatchObject({ from: "2026-11-02", to: "2026-11-20", label: "2–20 Nov 2026" });
    expect(dateRangeFromParams({ range: "custom", from: "2026-10-28", to: "2026-11-13" }, "2026-11-29").label).toBe("28 Oct – 13 Nov 2026");
    expect(dateRangeFromParams({ range: "custom", from: "2026-12-29", to: "2027-01-02" }, "2027-01-05").label).toBe("29 Dec 2026 – 2 Jan 2027");
    expect(dateRangeFromParams({ range: "custom", from: "2026-02-30" }, "2026-11-29").preset).toBe("all");
  });

  it("writes the range to the URL; the default preset leaves no param", () => {
    expect(paramsWithRange(new URLSearchParams("side=long&range=this-year"), { preset: "all" }).toString()).toBe("side=long");
    expect(paramsWithRange({}, { preset: "custom", from: "2026-11-01", to: "2026-11-05" }).toString()).toBe("range=custom&from=2026-11-01&to=2026-11-05");
  });
});

it("execution stars (0036): 1–5 and none from the URL, anything else dropped", () => {
  expect(filterFromParams(new URLSearchParams("stars=5&stars=none&stars=6&stars=x")).stars).toEqual([5, "none"]);
  expect(keysFromParams(new URLSearchParams("stars=4"), spec)).toEqual(["stars:4 stars"]);
});

it("rule missed (N05): rule ids from the URL, a chip only when the sources name the rule", () => {
  expect(filterFromParams(new URLSearchParams("rule_missed=r1&rule_missed=r2"), new Map(), { rulesMissed: true }).rulesMissed).toEqual(["r1", "r2"]);
  // Live pages don't opt in: their trades carry no missed rules, so the param must narrow nothing there.
  const live = filterFromParams(new URLSearchParams("rule_missed=r1"));
  expect(live.rulesMissed).toEqual([]);
  expect(isEmptyFilter(live)).toBe(true);
  // Nor is it detected or carried across tabs on a live page (Codex, 15 Dec): only the lab opts in.
  const onlyRule = new URLSearchParams("rule_missed=r1");
  expect(asksForFilters(onlyRule)).toBe(false);
  expect(carriedQuery(new URLSearchParams("rule_missed=r1&side=long"))).toBe("side=long");
  expect(asksForFilters(onlyRule, { rulesMissed: true })).toBe(true);
  expect(carriedQuery(onlyRule, { rulesMissed: true })).toBe("rule_missed=r1");
  expect(spec.flatMap((c) => c.groups).some((g) => g.id === "rule_missed")).toBe(false);
  const withRules = buildFilterSpec({ ...SRC, rules: [{ id: "r1", label: "SLQ · Entry inside the window" }] });
  const keys = keysFromParams(new URLSearchParams("rule_missed=r1"), withRules);
  expect(keys).toEqual(["rule_missed:SLQ · Entry inside the window"]);
  expect(chipLabel(keys[0]!, withRules)).toBe("Rule missed: SLQ · Entry inside the window");
  expect(paramsFromKeys([], withRules, new URLSearchParams("rule_missed=r1&range=all")).toString()).toBe("range=all");
});
