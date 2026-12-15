import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { withEvidence } from "./evidence";
import { journalTag, mistakeHref, tradeTab } from "./links";
import { pickWeeklyExamples, type ReviewSpotlightTradeInput } from "./week";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => client }));
const request = vi.fn<typeof fetch>();
const client = createClient("http://127.0.0.1:54321", "placeholder-key", { global: { fetch: request } });
const monday = "2026-11-16";
function trade(id: string, r: number, kept = false): ReviewSpotlightTradeInput {
  return {
    id, title: id, day: monday, closedAt: monday, href: `/trades/${id}`, r,
    mistakeTags: kept ? [] : ["sample"],
    snapshot: {
      model: { id: "model" }, gradedAt: monday, groups: [], discretionary: false, r,
      score: { passed: kept ? 1 : 0, total: 1 }, letter: kept ? "A+" : "X", verdict: kept ? "ok" : "rule-break",
    },
  };
}
const examples = pickWeeklyExamples([trade("win", 2), trade("other", 1), trade("loss", -1, true), trade("mistake", -2)], { monday });
const params = () => new URL(String(request.mock.calls[0]![0])).searchParams;

describe("weekly spotlight evidence", () => {
  beforeEach(() => {
    request.mockReset().mockImplementation(async () => Response.json([
      { id: "loss", notes: [], attachments: [{ count: 0 }] },
      { id: "win", notes: [{ search_text: "  First\n\tline " + "😀".repeat(140) }], attachments: [{ count: 2 }] },
      { id: "mistake", notes: [{ search_text: "  " }], attachments: [{ count: 0 }] },
    ]));
  });

  it("uses one left-embedded read for only the three winners and returns a single 140-character line", async () => {
    const result = await withEvidence(examples, false);
    expect(request).toHaveBeenCalledTimes(1);
    expect(Object.fromEntries(params())).toMatchObject({
      select: "id,notes(search_text),attachments(count)", id: "in.(win,loss,mistake)",
      "notes.trashed_at": "is.null", archived_at: "is.null", trade_type: "eq.live", backtest_session_id: "is.null",
    });
    expect(result.profitableRuleBreak?.trade.evidence).toEqual({ hasNote: true, noteExcerpt: "First line " + "😀".repeat(129), screenshotCount: 2 });
    expect(result.disciplinedLoss?.trade.evidence.hasNote).toBe(false);
    expect(result.recurringMistake?.trade.evidence).toEqual({ hasNote: true, noteExcerpt: null, screenshotCount: 0 });
  });

  it("keeps the trade links without claiming missing evidence when a read fails", async () => {
    request.mockResolvedValueOnce(Response.json({ message: "unavailable" }, { status: 400 }));
    const result = await withEvidence(examples, false);
    expect(result.profitableRuleBreak?.trade).toMatchObject({ strategyHref: "/trades/win?tab=strategy", evidenceUnavailable: true });
  });

  it("requests presence only in privacy mode and discards even an unexpected body", async () => {
    const result = await withEvidence(examples, true);
    expect(params().get("select")).toBe("id,notes(id),attachments(count)");
    expect(result.profitableRuleBreak?.trade.evidence).toEqual({ hasNote: true, noteExcerpt: null, screenshotCount: 2 });
    expect(JSON.stringify(result)).not.toContain("First");
  });

  it("skips empty weeks and deduplicates the recurring example", async () => {
    await withEvidence(pickWeeklyExamples([], { monday }), false);
    expect(request).not.toHaveBeenCalled();
    const prior = { ...trade("previous", 1), day: "2026-11-02" };
    const result = await withEvidence(pickWeeklyExamples([prior, trade("win", 2)], { monday }), false);
    expect(params().get("id")).toBe("in.(win)");
    expect(result.recurringMistake?.trade.evidence.screenshotCount).toBe(2);
  });
});

describe("review navigation", () => {
  it("accepts only supported single tab values", () => {
    for (const tab of ["notes", "attachments", "strategy", "running"]) expect(tradeTab(tab)).toBe(tab);
    for (const tab of ["unknown", ["notes", "attachments"], undefined]) expect(tradeTab(tab)).toBe("stats");
  });
  it.each([monday, "2026-10-26"])("preserves journal eligibility from %s through Friday", (from) => {
    const url = new URL(mistakeHref("tag-id", from, "2026-11-20"), "http://localhost");
    expect(url.pathname).toBe("/trades");
    expect(journalTag(url.searchParams)).toBe("tag-id");
    const params = Object.fromEntries(url.searchParams);
    expect(params).toEqual({ scope: "journal", range: "custom", from, to: "2026-11-20", tag: "tag-id", graded: "yes", disc: "exclude" });
    for (const key of Object.keys(params)) expect(journalTag({ ...params, [key]: "" })).toBeNull();
    expect(journalTag({ ...params, scope: ["journal", "backtest"] })).toBeNull();
  });
});
