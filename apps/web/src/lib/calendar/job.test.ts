import { BEA_ICS, BLS_ICS_SYNTHETIC, BOC_ICS, CENSUS_HTML, ECB_HTML, FED_JSON, STATCAN_HTML } from "@chartemis/core/calendar/samples";
import type { CalendarSourceId, SourceEvent } from "@chartemis/core";
import { describe, expect, it } from "vitest";
import { runCalendarJob } from "./job";

const SAMPLES: Record<CalendarSourceId, string> = {
  bls: BLS_ICS_SYNTHETIC,
  bea: BEA_ICS,
  census: CENSUS_HTML,
  fed: FED_JSON,
  boc: BOC_ICS,
  ecb: ECB_HTML,
  statcan: STATCAN_HTML,
};
/** 28 Nov 2026: every sample has events ahead of it. */
const NOW = new Date("2026-11-28T05:00:00Z");

function harness(overrides: Partial<Record<CalendarSourceId, () => Promise<readonly string[]>>> = {}) {
  const written = new Map<CalendarSourceId, readonly SourceEvent[]>();
  return {
    written,
    run: () =>
      runCalendarJob({
        now: NOW,
        fetchSource: (s) => (overrides[s] ? overrides[s]!() : Promise.resolve([SAMPLES[s]])),
        write: async (s, events) => {
          written.set(s, events);
          return events.filter((e) => e.at >= NOW).length;
        },
      }),
  };
}

describe("the daily calendar run", () => {
  it("writes every source, keeping only the last 35 days and later", async () => {
    const h = harness();
    const report = await h.run();
    expect(report.every((r) => r.ok)).toBe(true);
    expect([...h.written.keys()].sort()).toEqual(["bea", "bls", "boc", "census", "ecb", "fed", "statcan"]);
    // BEA's 2025 events are older than 35 days; its two November and December 2026 pairs remain.
    expect(h.written.get("bea")!.map((e) => e.at.toISOString())).toEqual([
      "2026-11-25T13:30:00.000Z",
      "2026-11-25T13:30:00.000Z",
      "2026-12-23T13:30:00.000Z",
      "2026-12-23T13:30:00.000Z",
    ]);
    expect(report.find((r) => r.source === "bls")!.skipped).toEqual([{ reason: "all-day event, no release time", text: "Federal holiday" }]);
  });

  it("one failing source doesn't stop the others, and says why", async () => {
    const h = harness({ bls: () => Promise.reject(new Error("www.bls.gov answered 403")) });
    const report = await h.run();
    expect(report.find((r) => r.source === "bls")).toMatchObject({ ok: false, stored: null, error: "www.bls.gov answered 403" });
    expect(report.filter((r) => r.ok)).toHaveLength(6);
    expect(h.written.has("bls")).toBe(false);
  });

  it("a page that parses to no upcoming events is never written, so stored rows stay", async () => {
    const h = harness({ ecb: () => Promise.resolve(["<html>redesigned</html>"]) });
    const report = await h.run();
    expect(report.find((r) => r.source === "ecb")).toMatchObject({ ok: false, events: 0, error: expect.stringMatching(/^No upcoming events parsed/) });
    expect(h.written.has("ecb")).toBe(false);
  });

  it("a refused write is reported for that source only", async () => {
    const report = await runCalendarJob({
      now: NOW,
      fetchSource: (s) => Promise.resolve([SAMPLES[s]]),
      write: async (s) => {
        if (s === "fed") throw new Error("Each event needs source_id, title, currency, an ISO time and time_basis.");
        return 1;
      },
    });
    expect(report.find((r) => r.source === "fed")).toMatchObject({ ok: false, error: expect.stringMatching(/^Each event needs/) });
    expect(report.filter((r) => r.ok)).toHaveLength(6);
  });
});
