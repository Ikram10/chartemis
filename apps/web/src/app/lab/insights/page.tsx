import { insightCounts } from "@chartemis/core";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { InsightsCatalogue } from "@/components/insights/insights-catalogue";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LAB_INSIGHTS, SAMPLE_FACTS } from "@/lab/insights-data";

/** The insights catalogue (5E Checkpoint A): each insight's proposed threshold, a sample sentence and the fixture month's count. */
export default function LabInsightsPage() {
  const counts = Object.fromEntries(insightCounts(LAB_INSIGHTS).map((c) => [c.key, c.count]));
  return (
    <AppShell active="reports" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Insights" soon dateRange="" account={null} />
        <InsightsCatalogue counts={counts} sampleFacts={SAMPLE_FACTS} countsLabel="Fixture month" />
      </div>
    </AppShell>
  );
}
