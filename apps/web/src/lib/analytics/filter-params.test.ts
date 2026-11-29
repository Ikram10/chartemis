import { describe, expect, it } from "vitest";
import { buildFilterSpec, chipLabel, dateRangeFromParams, filterFromParams, keysFromParams, paramsFromKeys, paramsWithRange, tagIndexOf, type FilterSources } from "./filter-params";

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
    const keys = ["Symbol:EUR/USD", "Side:Short", "Mistakes:market chased", "Model:No model", "Session:Outside every session", "R-multiple ≥ 1.5", "Discretionary:Leave out discretionary"];
    const params = paramsFromKeys(keys, spec, new URLSearchParams("range=this-month&view=day"));
    expect(params.toString()).toBe("range=this-month&view=day&symbol=EUR%2FUSD&side=short&r_min=1.5&tag=t1&session=%7Enone&model=%7Enone&disc=exclude");
    expect(keysFromParams(params, spec).sort()).toEqual([...keys].sort());
    expect(chipLabel("Side:Short")).toBe("Side: Short");
  });

  it("drops unknown values and bad numbers", () => {
    expect(keysFromParams(new URLSearchParams("side=up&r_min=abc&r_max=0x10&tag=nope&symbol=EUR/USD"), spec)).toEqual(["Symbol:EUR/USD"]);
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

describe("date range", () => {
  it("works the presets out against today", () => {
    expect(dateRangeFromParams({}, "2026-11-29")).toEqual({ preset: "all", label: "All time" });
    expect(dateRangeFromParams({ range: "this-month" }, "2026-11-29")).toMatchObject({ from: "2026-11-01", to: "2026-11-29" });
    expect(dateRangeFromParams({ range: "last-month" }, "2027-01-10")).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(dateRangeFromParams({ range: "this-year" }, "2026-11-29")).toMatchObject({ from: "2026-01-01" });
    expect(dateRangeFromParams({}, "2026-11-29", "this-month").preset).toBe("this-month");
  });

  it("custom ranges are checked and put in order; nonsense falls back to all", () => {
    expect(dateRangeFromParams({ range: "custom", from: "2026-11-20", to: "2026-11-02" }, "2026-11-29")).toMatchObject({ from: "2026-11-02", to: "2026-11-20", label: "2 Nov 2026 – 20 Nov 2026" });
    expect(dateRangeFromParams({ range: "custom", from: "2026-02-30" }, "2026-11-29").preset).toBe("all");
  });

  it("writes the range to the URL; the default preset leaves no param", () => {
    expect(paramsWithRange(new URLSearchParams("side=long&range=this-year"), { preset: "all" }).toString()).toBe("side=long");
    expect(paramsWithRange({}, { preset: "custom", from: "2026-11-01", to: "2026-11-05" }).toString()).toBe("range=custom&from=2026-11-01&to=2026-11-05");
  });
});
