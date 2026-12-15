import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveTrade } from "@/lib/analytics/dataset";
import { missedRulesOf } from "@/lib/analytics/dataset";
import type { GradedItem } from "@/lib/grading/figures";
import { LAB_FILTER_SOURCES } from "@/lab/filter-data";
import { LAB_MISTAKE_IDS, labEvidenceView } from "@/lab/evidence-data";
import { LAB_EVIDENCE_GRADES, LAB_MODELS_REPORT, labEvidenceTrades } from "@/lab/reports-figures";
import { tagIndexOf } from "@/lib/analytics/filter-params";
import { evidenceTradeIds, liveEvidenceScope, liveEvidenceView, mistakeIdsOf } from "./live";
import { MAX_SCREENSHOT_IDS, screenshotCounts } from "./screenshot-counts";

vi.mock("server-only", () => ({}));
let broken = false;
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    if (broken) throw new Error("no client");
    return client;
  },
}));
const request = vi.fn<typeof fetch>();
const client = createClient("http://127.0.0.1:54321", "placeholder-key", { global: { fetch: request } });
const params = () => new URL(String(request.mock.calls[0]![0])).searchParams;

/** The fixture month as the live dataset would hold it (N05): the same builders the live pages call. */
const trades = labEvidenceTrades({}) as unknown as LiveTrade[];
const dataset = { grades: LAB_EVIDENCE_GRADES, tagIndex: tagIndexOf(LAB_FILTER_SOURCES), accounts: [{ name: "FTMO 100k" }] } as never;
const RULE = "slq.s2.dxy-confirmed";

beforeEach(() => {
  request.mockReset().mockImplementation(async () => Response.json([{ id: "16-nov", attachments: [{ count: 2 }] }]));
});

describe("screenshot counts (N05)", () => {
  it("reads ids only, live, not removed, no session, in one request", async () => {
    expect(await screenshotCounts(["16-nov", "16-nov"])).toEqual({ "16-nov": 2 });
    expect(request).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(params())).toMatchObject({ select: "id,attachments(count)", id: "in.(16-nov)", trade_type: "eq.live", archived_at: "is.null", backtest_session_id: "is.null" });
  });

  it("asks for nothing with no rows, caps the ids, and leaves the column out when the read fails", async () => {
    expect(await screenshotCounts([])).toEqual({});
    expect(request).not.toHaveBeenCalled();
    await screenshotCounts(Array.from({ length: MAX_SCREENSHOT_IDS + 5 }, (_, i) => `t${i}`));
    expect(params().get("id")!.split(",")).toHaveLength(MAX_SCREENSHOT_IDS);
    request.mockResolvedValueOnce(Response.json({ message: "unavailable" }, { status: 400 }));
    expect(await screenshotCounts(["16-nov"])).toBeUndefined();
    broken = true;
    expect(await screenshotCounts(["16-nov"])).toBeUndefined();
    broken = false;
  });
});

describe("the live Evidence sheet", () => {
  it("is the lab's sheet with live links and the screenshot counts read for its rows", async () => {
    const view = await liveEvidenceView({ ref: { kind: "rule", id: RULE }, dataset, trades, models: LAB_MODELS_REPORT, mistakesCategory: "mistakes", scope: "s", carried: "side=long" });
    const lab = labEvidenceView(new URLSearchParams(`evidence=rule:${RULE}`))!;
    expect(view!.evidence).toEqual(lab.evidence);
    expect(view!.tradeHref["16-nov"]).toBe("/trades/16-nov?tab=strategy");
    expect(view!.tradesHref).toBe(`/trades?side=long&evidence=rule%3A${RULE.replace(/\./g, ".")}`);
    expect(view!.screenshots).toEqual({ "16-nov": 2 });
  });

  it("reads nothing when no evidence is asked or the id isn't a figure", async () => {
    expect(await liveEvidenceView({ ref: null, dataset, trades, models: LAB_MODELS_REPORT, mistakesCategory: "mistakes", scope: "s", carried: "" })).toBeNull();
    expect(await liveEvidenceView({ ref: { kind: "rule", id: "nope" }, dataset, trades, models: LAB_MODELS_REPORT, mistakesCategory: "mistakes", scope: "s", carried: "" })).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("Open in Trades lists the sheet's trades; a tag outside Mistakes lists none", () => {
    const chased = LAB_MISTAKE_IDS["market chased"]!;
    expect([...evidenceTradeIds({ kind: "tag", id: chased }, trades, dataset, "mistakes")]).toEqual(["3-nov"]);
    expect([...evidenceTradeIds({ kind: "rule", id: RULE }, trades, dataset, "mistakes")]).toEqual(labEvidenceView(new URLSearchParams(`evidence=rule:${RULE}`))!.evidence.rows.map((r) => r.id));
    expect(evidenceTradeIds({ kind: "tag", id: chased }, trades, dataset, null).size).toBe(0);
    const setup = LAB_FILTER_SOURCES.tagCategories.find((c) => c.id !== "mistakes")!.tags[0]!.id;
    expect(evidenceTradeIds({ kind: "tag", id: setup }, trades, dataset, "mistakes").size).toBe(0);
  });

  it("a historical (archived) Mistake still opens its evidence, and an active tag wins its value", () => {
    const chased = LAB_MISTAKE_IDS["market chased"]!;
    const active = new Map([...tagIndexOf(LAB_FILTER_SOURCES)].filter(([id]) => id !== chased));
    const historical = new Map([...active, ["archived-chased", { category: "mistakes", value: "market chased" }], ["old-pre-target", { category: "mistakes", value: "pre-target exit" }]]);
    const withArchive = { ...(dataset as object), tagIndex: active, historicalTags: historical } as never;
    expect(mistakeIdsOf({ sources: LAB_FILTER_SOURCES, ...(withArchive as object) } as never, "mistakes")).toMatchObject({ "market chased": "archived-chased", "pre-target exit": LAB_MISTAKE_IDS["pre-target exit"] });
    expect([...evidenceTradeIds({ kind: "tag", id: "archived-chased" }, trades, withArchive, "mistakes")]).toEqual(["3-nov"]);
  });

  it("names the accounts read and the Mistakes ids", () => {
    expect(liveEvidenceScope({ accounts: [{ name: "FTMO 100k" }] } as never, "November 2026", true)).toBe("November 2026 · the header's filters · FTMO 100k");
    expect(liveEvidenceScope({ accounts: [{}, {}] } as never, "All dates", false)).toBe("All dates · 2 live accounts");
    const index = tagIndexOf(LAB_FILTER_SOURCES);
    expect(mistakeIdsOf({ sources: LAB_FILTER_SOURCES, tagIndex: index } as never, "mistakes")).toEqual(LAB_MISTAKE_IDS);
    expect(mistakeIdsOf({ sources: LAB_FILTER_SOURCES, tagIndex: index } as never, null)).toEqual({});
  });
});

describe("Rule missed choices from your grades", () => {
  const grade = (id: string, at: string, text: string, discretionary = false): GradedItem => ({
    snapshot: { discretionary, model: { id: "m1" }, r: -1, gradedAt: at, groups: [{ id: "g", title: "G", graded: true, rules: [{ id, text, kind: "check", result: "missed" }] }] } as never,
  });
  it("lists each missed rule once, by its newest text, and leaves discretionary grades out", () => {
    const grades = new Map([
      ["a", grade("r1", "2026-11-01", "Old words")],
      ["b", grade("r1", "2026-11-05", "New words")],
      ["c", grade("r2", "2026-11-03", "Only on a discretionary trade", true)],
    ]);
    expect(missedRulesOf(grades, (id) => (id === "m1" ? "SLQ" : "?"))).toEqual([{ id: "r1", label: "SLQ · New words" }]);
  });
});
