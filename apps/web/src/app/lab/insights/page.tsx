import { INSIGHTS, insightCounts, type Insight, type InsightKey } from "@chartemis/core";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { DayInsightsButton, InsightsPopover } from "@/components/insights/insight-list";
import { InsightsCatalogue } from "@/components/insights/insights-catalogue";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LAB_INSIGHTS, SAMPLE_FACTS } from "@/lab/insights-data";

/** A sample insight with its sample numbers (labelled as such on the page). */
const sample = (key: InsightKey, tradeId: string | null): Insight => ({ key, level: INSIGHTS[key].level, tone: INSIGHTS[key].tone, day: "2026-11-20", tradeId, facts: SAMPLE_FACTS[key] });
const WITH_WARNING = [sample("revenge-cycle", "t2"), sample("scale-out", "t2")];
const QUIET = [sample("perfect-day", null), sample("scale-out", "t1")];

/** The insights catalogue (5E Checkpoint A): each insight's proposed threshold, a sample sentence and the fixture month's count. */
export default function LabInsightsPage() {
  const counts = Object.fromEntries(insightCounts(LAB_INSIGHTS).map((c) => [c.key, c.count]));
  return (
    <AppShell active={null} now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Insights" soon dateRange="" account={null} />
        <section aria-labelledby="insights-buttons" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="insights-buttons" className="type-card-title">
            How they show
          </h2>
          <p className="type-label text-muted-foreground">Sample insights, not from the fixture month: with a warning the buttons lead with it in ochre; without, the count is muted.</p>
          <div className="flex flex-wrap items-center gap-6">
            <span className="type-label inline-flex items-center gap-2 text-muted-foreground">
              Trade page <InsightsPopover insights={WITH_WARNING} />
            </span>
            <span className="type-label inline-flex items-center gap-2 text-muted-foreground">
              Day card <DayInsightsButton insights={WITH_WARNING} dayLabel="Fri, 20 Nov 2026 (sample)" />
            </span>
            <span className="type-label inline-flex items-center gap-2 text-muted-foreground">
              No warning <DayInsightsButton insights={QUIET} dayLabel="Fri, 20 Nov 2026 (sample, quiet)" />
            </span>
          </div>
        </section>
        <InsightsCatalogue counts={counts} sampleFacts={SAMPLE_FACTS} countsLabel="Fixture month" />
      </div>
    </AppShell>
  );
}
