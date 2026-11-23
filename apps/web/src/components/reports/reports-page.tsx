import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import { OverviewTab } from "./overview-tab";
import { PerformanceTab } from "./performance-tab";
import { ReportsNav, type ReportsTab } from "./reports-nav";
import { CalendarTab } from "./calendar-tab";
import { CompareTab } from "./compare-tab";
import { RecapView } from "./recap-view";
import { RecapsTab } from "./recaps-tab";
import { TagReport } from "./tag-report";

/** The Reports lab screen (design-direction §2.8). */
export function ReportsPage({ tab, category, recapId, compareGenerated = true }: { tab: ReportsTab; category?: string; recapId?: string; compareGenerated?: boolean }) {
  return (
    <AppShell active="reports" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader
          breadcrumb="Tracking"
          title="Reports"
          slogan="Trust the data. Execute the edge."
          filterCategories={FILTER_CATEGORIES}
          dateRange="Nov 2026"
          account="FTMO 100k · Challenge"
          actions={<ReportsNav tab={tab} category={category} />}
        />
        {tab === "performance" ? (
          <PerformanceTab />
        ) : tab === "overview" ? (
          <OverviewTab />
        ) : tab === "compare" ? (
          <CompareTab generated={compareGenerated} />
        ) : tab === "calendar" ? (
          <CalendarTab />
        ) : tab === "recaps" ? (
          recapId ? <RecapView id={recapId} /> : <RecapsTab />
        ) : (
          <TagReport categoryId={category!} />
        )}
      </div>
    </AppShell>
  );
}
