import { PanelSkeleton } from "@/components/states";
import { ChartLine } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressRulesEditor } from "@/components/progress/progress-rules-editor";
import { FiguresUnavailable } from "@/components/dashboard/app-dashboard";
import { JournalFrame, NeedsZone } from "@/components/today/journal-frame";
import { saveProgressRule } from "@/lib/journal/actions";
import { loadJournal } from "@/lib/journal/data";

export const metadata: Metadata = { title: "Edit rules · Progress Tracker" };

/** The Progress rules (4D-i): each on or off, Journal by with its time; each change saves at once. */
export default function ProgressEditRoute() {
  return (
    <JournalFrame active="progress" title="Progress Tracker" icon={<ChartLine />} privacyOnly>
      <Suspense fallback={<PanelSkeleton shape="form" label="Loading your rules" className="h-[360px]" />}>
        <Loaded />
      </Suspense>
    </JournalFrame>
  );
}

async function Loaded() {
  const data = await loadJournal("/progress/edit");
  if (!data.settings) return <NeedsZone />;
  if (!data.progress) return <FiguresUnavailable label="Progress rules" what="Your Progress rules" />;
  return <ProgressRulesEditor rules={data.progress.rules} backHref="/progress" save={saveProgressRule} />;
}
