"use client";

import type { ReactNode } from "react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { AttachmentBackendProvider } from "@/components/attachments/backend-context";
import { LiveToday, type TodayTab } from "@/components/today/live-today";
import { LAB_ATTACHMENTS } from "@/lab/lab-attachments";
import type { JournalDay } from "@/lib/journal/data";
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
  rev: 1,
};

/** The real Today on the fixture day; saves pretend (the rev goes up), nothing is stored. */
export function LabDay({ tab, journal, template, todayCard }: { tab: TodayTab; journal: ProgressCheckRow | null; template: { name: string; body: string }; todayCard: ReactNode }) {
  return (
    <LiveToday
      tab={tab}
      day="2026-11-19"
      entry={{ ...ENTRY, plan: template.body }}
      summary={{ trades: 1, ungraded: 1, netR: 1.95, withR: 1, rows: [{ id: "19-nov", symbol: "EURUSD", direction: "short", openedAt: "2026-11-19T08:42:00Z", r: 1.95, graded: false, toGrade: true }] }}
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
