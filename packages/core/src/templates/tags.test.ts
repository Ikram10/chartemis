/**
 * The London/NY FX tag library against audit_rubric §4 and playbook §8. These checks moved here from
 * the retired taxonomy config tests (Phase 4A-ii); the template is now the one place these tags live.
 * Scopes name model template keys, so the template keys stand in for model ids here.
 */
import { describe, expect, it } from "vitest";
import { checkTags } from "../models/tags";
import { MODEL_TEMPLATES } from "./models";
import { TAG_LIBRARY_TEMPLATE, tagId } from "./tags";
import { TRADING_TEMPLATE_LONDON_NY } from "./trading";

const cat = (id: string) => TAG_LIBRARY_TEMPLATE.find((c) => c.id === id)!;
const values = (id: string, model?: string) => cat(id).tags.filter((t) => model === undefined || t.models.includes(model)).map((t) => t.value);
const id = (category: string, value: string) => tagId(category, value);

describe("tag library template (audit_rubric §4, playbook §8)", () => {
  it("has the categories, in order: Model, Session and Execution Window are not tags (3R)", () => {
    expect(TAG_LIBRARY_TEMPLATE.map((c) => c.id)).toEqual(["setups", "slq-trend", "slq-context", "discretion", "trend", "premiumDiscount", "poi", "news", "mistakes"]);
  });

  it("has 18 setup tags (with the SLQ picks and discretion), each setup tied to one model", () => {
    const all = ["setups", "slq-trend", "slq-context", "discretion"].flatMap((c) => cat(c).tags);
    expect(all).toHaveLength(18);
    for (const t of cat("setups").tags) expect(t.models, t.value).toHaveLength(1);
  });

  it("SLQ follows playbook §8: four setups, one required pro/counter pick, optional pd swept", () => {
    expect(values("setups", "slq")).toEqual(["slq london sweep asia", "slq frankfurt sweep asia", "slq ny sweep london", "slq lull sweep london"]);
    expect(cat("slq-trend")).toMatchObject({ pickOne: true, required: true, models: ["slq"] });
    expect(values("slq-trend")).toEqual(["pro trend", "counter trend"]);
    expect(cat("slq-context")).toMatchObject({ pickOne: true, required: false, models: ["slq"] });
    expect(values("slq-context")).toEqual(["pd swept"]);
  });

  it("Trend, Premium/Discount and Point of Interest are SMC only; News and Mistakes apply to every trade", () => {
    for (const c of ["trend", "premiumDiscount", "poi"]) expect(cat(c), c).toMatchObject({ models: ["smc", "smc-2-0"], noModel: false });
    for (const c of ["news", "mistakes", "discretion"]) expect(cat(c), c).toMatchObject({ models: [], noModel: true });
  });

  it("has the eight audit_rubric §4 mistake tags; dual sweep violation is SLQ and SMC 2.0 only (Q55)", () => {
    expect(values("mistakes")).toEqual([
      "counter htf fade",
      "market chased",
      "entry can be refined",
      "premature breakeven",
      "pre-target exit",
      "wrong trigger",
      "dual sweep violation",
      "no dxy confirmation",
    ]);
    expect(cat("mistakes").tags.find((t) => t.value === "dual sweep violation")).toMatchObject({ models: ["slq", "smc-2-0"], noModel: false });
  });

  it("the SMC 2.0 setup follows playbook §8: no dual sweep, one side swept allowed", () => {
    expect(cat("setups").tags.find((t) => t.value === "smc 2.0 m5 liquidation")?.description).toContain("No dual sweep (one side swept allowed)");
  });

  it("tag values are unique within each category", () => {
    for (const c of TAG_LIBRARY_TEMPLATE) expect(new Set(c.tags.map((t) => t.value)).size, c.id).toBe(c.tags.length);
  });
});

describe("tag checks on the template (the old trade tag checks)", () => {
  it("accepts a valid SLQ trade and a valid SMC trade", () => {
    expect(
      checkTags(TAG_LIBRARY_TEMPLATE, "slq", [id("setups", "slq lull sweep london"), id("slq-trend", "counter trend"), id("slq-context", "pd swept"), id("news", "no news"), id("mistakes", "market chased")]),
    ).toEqual([]);
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "smc", [id("setups", "london sweep asia"), id("trend", "trending"), id("poi", "strong"), id("premiumDiscount", "discount")])).toEqual([]);
  });

  it("refuses dual sweep violation on Traditional SMC (Q55), SMC-only tags on SLQ, cross-model setups and a missing or double pick", () => {
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "smc", [id("setups", "london sweep asia"), id("mistakes", "dual sweep violation")])).toEqual(["dual sweep violation doesn't apply to this trade's model."]);
    const slq = id("setups", "slq ny sweep london");
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "slq", [slq, id("slq-trend", "pro trend"), id("poi", "strong")])).toEqual(["strong doesn't apply to this trade's model."]);
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "slq", [slq])).toEqual(["SLQ trend: one is needed."]);
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "slq", [slq, id("slq-trend", "pro trend"), id("slq-trend", "counter trend")])).toEqual(["SLQ trend: pick one, not 2."]);
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "smc", [id("setups", "london sweep asia"), id("slq-trend", "pro trend")])).toEqual(["pro trend doesn't apply to this trade's model."]);
  });

  it("an SLQ trade needs its setup; another model's setup is refused; discretion may sit beside the setup (Q101)", () => {
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "slq", [id("slq-trend", "pro trend")])).toEqual(["Setups: one is needed."]);
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "slq", [id("setups", "london sweep asia"), id("slq-trend", "pro trend")])).toEqual(["london sweep asia doesn't apply to this trade's model."]);
    expect(checkTags(TAG_LIBRARY_TEMPLATE, "slq", [id("setups", "slq ny sweep london"), id("slq-trend", "pro trend"), id("discretion", "discretion")])).toEqual([]);
  });

  it("a trade with no model carries News, Mistakes (all but dual sweep) and the discretion tag, and nothing scoped to a model (Q29, Q101)", () => {
    expect(checkTags(TAG_LIBRARY_TEMPLATE, null, [id("discretion", "discretion"), id("news", "no news"), id("mistakes", "market chased"), id("mistakes", "wrong trigger")])).toEqual([]);
    expect(
      checkTags(TAG_LIBRARY_TEMPLATE, null, [id("trend", "trending"), id("poi", "strong"), id("premiumDiscount", "discount"), id("mistakes", "dual sweep violation"), id("slq-trend", "pro trend")]),
    ).toEqual([
      "trending doesn't apply to this trade's model.",
      "strong doesn't apply to this trade's model.",
      "discount doesn't apply to this trade's model.",
      "dual sweep violation doesn't apply to this trade's model.",
      "pro trend doesn't apply to this trade's model.",
    ]);
  });
});

describe("model templates against audit_rubric §1 (were the rubric config checks)", () => {
  it("each model has five graded sections with the rubric's star names and a pass mark of 4 of 5", () => {
    for (const m of MODEL_TEMPLATES) {
      expect(m.groups.filter((g) => g.graded).map((g) => g.title), m.name).toEqual(["Context & Window", "Liquidity & DXY", "Trigger & Location", "Execution & Risk", "Management"]);
      expect(m.passMark, m.name).toBe(0.8); // 4 of 5 sections
    }
  });

  it("the automatic fails are hard rules, each adding its own Mistakes tag; dual sweep only on SLQ and SMC 2.0", () => {
    const mistakes = new Map(cat("mistakes").tags.map((t) => [t.id, t.value]));
    const hard = (key: string) =>
      MODEL_TEMPLATES.find((m) => m.key === key)!
        .groups.flatMap((g) => g.rules)
        .filter((r) => r.kind === "hard")
        .map((r) => mistakes.get(r.mistakeTagId ?? ""));
    expect(hard("slq").sort()).toEqual(["dual sweep violation", "no dxy confirmation", "wrong trigger"]);
    expect(hard("smc").sort()).toEqual(["no dxy confirmation", "wrong trigger"]);
    expect(hard("smc-2-0").sort()).toEqual(["dual sweep violation", "no dxy confirmation", "wrong trigger"]);
  });

  it("derived Execution Window and Session tags come from the settings template (audit_rubric §4)", () => {
    expect(TRADING_TEMPLATE_LONDON_NY.executionWindows.map((w) => w.label)).toEqual(["7 - 8am", "8 - 9am", "9 - 10am", "12 - 1pm", "1 - 2pm", "2 - 3pm", "3 - 4pm"]);
    const traded = new Set(TRADING_TEMPLATE_LONDON_NY.executionWindows.map((w) => w.sessionId));
    expect(TRADING_TEMPLATE_LONDON_NY.sessions.filter((s) => traded.has(s.id)).map((s) => s.label.toLowerCase())).toEqual(["london", "new york"]);
  });
});
