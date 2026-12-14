"use client";

import type { ReactNode } from "react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { AttachmentBackendProvider } from "@/components/attachments/backend-context";
import { LiveToday, type TodayTab } from "@/components/today/live-today";
import { LAB_ATTACHMENTS } from "@/lab/lab-attachments";
import { closeSummary, type CloseSummary } from "@/lib/journal/close-summary";
import type { JournalDay, TodaySummary } from "@/lib/journal/data";
import type { StoredReview } from "@/lib/grading/stored";
import { gradedTrades } from "@/lab/next-models-data";
import type { ProgressCheckRow } from "@/lib/progress/view";

/** 19 Nov in the lab: the plan first saved at 07:12, one trade (+1.95R) still to grade, the day open. */
const ENTRY: JournalDay = {
  day: "2026-11-19",
  plan: null,
  planFirstSavedAt: "2026-11-19T07:12:00Z",
  planSavedAt: "2026-11-19T07:12:00Z",
  mood: null,
  sleep: null,
  confidence: null,
  note: null,
  closedAt: null,
  tomorrow: null,
  rev: 1,
};

const TODAY: TodaySummary = { trades: 1, ungraded: 1, netR: 1.95, withR: 1, rows: [{ id: "19-nov", symbol: "EURUSD", direction: "short", openedAt: "2026-11-19T08:42:00Z", r: 1.95, graded: false, toGrade: true }] };
const TODAY_NO_TRADES: TodaySummary = { trades: 0, ungraded: 0, netR: null, withR: 0, rows: [] };

/**
 * A graded sample day for Close's summary (audit P1-3): the fixture SLQ trades of 3 Nov (a rule
 * break) and 9 Nov (5 of 5), with their stored grades, set on 19 Nov so the page reads as one day.
 */
const GRADED_DAYS = ["3 Nov", "9 Nov"];
function gradedSample(): { summary: TodaySummary; close: CloseSummary } {
  const graded = gradedTrades("slq").filter((g) => GRADED_DAYS.includes(g.trade.day));
  const rows = graded.map((g, i) => ({
    id: `sample-${i}`,
    symbol: g.trade.pair.replace("/", ""),
    direction: g.trade.direction === "Long" ? ("long" as const) : ("short" as const),
    openedAt: `2026-11-19T${g.trade.time}:00Z`,
    r: g.trade.r,
    graded: true,
    toGrade: false,
  }));
  const reviews = new Map<string, StoredReview>(
    graded.map((g, i) => [
      `sample-${i}`,
      {
        snapshot: g.snapshot,
        verdict: g.snapshot.verdict === "open" ? "ok" : g.snapshot.verdict,
        aPlus: g.snapshot.verdict === "ok" && g.snapshot.score.passed === g.snapshot.score.total,
        score: g.snapshot.score,
        discretionary: false,
        executionStars: null,
        modelId: g.snapshot.model.id,
        emotion: null,
        gradedAt: g.snapshot.gradedAt,
        tags: [],
        reasons: {},
        gradedAs: { r: g.trade.r, net: g.trade.net, lots: null, closedAt: null },
      },
    ]),
  );
  const netR = rows.reduce((a, t) => a + t.r, 0);
  return {
    summary: { trades: rows.length, ungraded: 0, netR, withR: rows.length, rows },
    close: closeSummary(rows, reviews, "Bias: short below the Asia high, no trade above it."),
  };
}

export type LabDayVariant = "graded" | "no-trades" | "limits";

/** The real Today on the fixture day; saves pretend (the rev goes up), nothing is stored. */
export function LabDay({ tab, journal, template, todayCard, variant }: { tab: TodayTab; journal: ProgressCheckRow | null; template: { name: string; body: string }; todayCard: ReactNode; variant?: LabDayVariant }) {
  const sample = variant === "graded" ? gradedSample() : null;
  const noTrades = variant === "no-trades";
  const summary = sample?.summary ?? (noTrades ? TODAY_NO_TRADES : TODAY);
  const entry = sample
    ? { ...ENTRY, plan: "Bias: short below the Asia high, no trade above it.", mood: 7, sleep: 6, tomorrow: null }
    : noTrades
      ? { ...ENTRY, planFirstSavedAt: "2026-11-19T06:55:00Z", planSavedAt: "2026-11-19T06:55:00Z", plan: "No clean setup in London or NY; stayed flat." }
      : { ...ENTRY, plan: template.body };
  const close =
    tab === "close"
      ? (sample?.close ?? closeSummary(summary.rows, new Map(), entry.plan ?? template.body))
      : undefined;
  return (
    <LiveToday
      tab={tab}
      day="2026-11-19"
      entry={entry}
      summary={summary}
      close={close}
      // 18 Nov's close carried over to the 19th's Prepare (a sample line).
      carried={tab === "prepare" ? { day: "2026-11-18", text: "Wait for the New York open before any entry on EUR/USD." } : null}
      journal={journal}
      timeZone="Europe/London"
      template={template}
      todayCard={todayCard}
      screenshots={
        tab === "prepare" ? (
          // 19 Nov's sample screenshot; nothing is uploaded in the lab.
          <AttachmentBackendProvider backend={LAB_ATTACHMENTS}>
            <AttachmentGallery owner={{ kind: "day", id: "2026-11-19" }} className="mt-2" />
          </AttachmentBackendProvider>
        ) : undefined
      }
      actions={{ saveEntry: async (_d, rev) => ({ ok: true, rev: rev + 1 }), setClosed: async (_d, _c, rev) => ({ ok: true, rev: rev + 1 }) }}
      links={{ prepare: "/lab/app-shell/day", close: "/lab/app-shell/day/close", grade: "/lab/grade", progress: "/lab/progress", trade: "/lab/app-shell/trade/" }}
    />
  );
}
