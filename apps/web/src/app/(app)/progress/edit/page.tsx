import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressRulesEditor } from "@/components/progress/progress-rules-editor";
import { JournalFrame, NeedsZone } from "@/components/today/journal-frame";
import { saveProgressRule } from "@/lib/journal/actions";
import { loadJournal } from "@/lib/journal/data";

export const metadata: Metadata = { title: "Edit rules · Progress Tracker" };

/** The Progress rules (4D-i): each on or off, Journal by with its time; each change saves at once. */
export default function ProgressEditRoute() {
  return (
    <JournalFrame active="progress" title="Progress Tracker">
      <Suspense fallback={<div aria-busy className="card-surface h-[360px]"><span className="sr-only">Loading your rules</span></div>}>
        <Loaded />
      </Suspense>
    </JournalFrame>
  );
}

async function Loaded() {
  const data = await loadJournal("/progress/edit");
  if (!data.settings) return <NeedsZone />;
  return <ProgressRulesEditor rules={data.progress.rules} backHref="/progress" save={saveProgressRule} />;
}
