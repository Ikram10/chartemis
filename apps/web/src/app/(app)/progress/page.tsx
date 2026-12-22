import { PanelSkeleton } from "@/components/states";
import { ChartLine } from "lucide-react";
import { StreamedContext } from "@/components/shell/page-title";
import { ProgressContext } from "@/components/shell/title-contexts";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgressTracker } from "@/components/progress/progress-tracker";
import { FiguresUnavailable } from "@/components/dashboard/app-dashboard";
import { JournalFrame, NeedsZone } from "@/components/today/journal-frame";
import { loadJournal } from "@/lib/journal/data";

export const metadata: Metadata = { title: "Progress Tracker" };

/** Progress (4D-i): your journal and trades over the last 13 weeks, scored on read. */
export default function ProgressRoute() {
  return (
    <JournalFrame active="progress" title="Progress Tracker" icon={<ChartLine />} context={<StreamedContext><ProgressContext pathname="/progress" /></StreamedContext>} privacyOnly>
      <Suspense fallback={<PanelSkeleton label="Loading your progress" className="h-[560px]" />}>
        <Loaded />
      </Suspense>
    </JournalFrame>
  );
}

async function Loaded() {
  const data = await loadJournal("/progress");
  if (!data.settings) return <NeedsZone />;
  if (!data.progress) return <FiguresUnavailable label="Progress" what="Your progress" />;
  return <ProgressTracker view={data.progress} />;
}
