import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { CalendarTab } from "@/components/reports/calendar-tab";
import { CompareTab } from "@/components/reports/compare-tab";
import { ModelsReport } from "@/components/reports/models-report";
import { OverviewTab } from "@/components/reports/overview-tab";
import { PerformanceTab } from "@/components/reports/performance-tab";
import { RecapView } from "@/components/reports/recap-view";
import { RecapsTab } from "@/components/reports/recaps-tab";
import { ReportsProvider } from "@/components/reports/reports-context";
import { ReportsNav, type ReportsTab } from "@/components/reports/reports-nav";
import { TagReport } from "@/components/reports/tag-report";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { TAG_CATEGORIES } from "./reports-data";
import { LAB_MODELS_REPORT, LAB_REPORTS, LAB_START_BALANCE, LAB_TAG_DESCRIPTIONS, labTagReport } from "./reports-figures";
import { FILTER_CATEGORIES } from "./system-data";

/** The Reports lab screen (design-direction §2.8) on the fixture month, through the shared builder (5C). */
export function ReportsPage({ tab, category, recapId, compareGenerated = true }: { tab: ReportsTab; category?: string; recapId?: string; compareGenerated?: boolean }) {
  const report = tab === "tags" && category ? labTagReport(category) : undefined;
  return (
    <AppShell active="reports" now={LAB_NOW}>
      <ReportsProvider value={{ figures: LAB_REPORTS, startBalance: LAB_START_BALANCE, periodLabel: "Nov 2026", tradeHrefBase: "/lab/trade/", dayHrefBase: "/lab/trades/day#day-", dayAnchor: "dayOfMonth", exportSoon: true }}>
        <div className="flex flex-col gap-6">
          <PageHeader
            title="Reports"
            slogan="Trust the data. Execute the edge."
            filterCategories={FILTER_CATEGORIES}
            dateRange="Nov 2026"
            account="FTMO 100k · Challenge"
            actions={<ReportsNav tab={tab} category={category} basePath="/lab/reports" categories={TAG_CATEGORIES} />}
          />
          {tab === "performance" ? (
            <PerformanceTab />
          ) : tab === "overview" ? (
            <OverviewTab />
          ) : tab === "models" ? (
            <ModelsReport models={LAB_MODELS_REPORT} />
          ) : tab === "compare" ? (
            <CompareTab generated={compareGenerated} />
          ) : tab === "calendar" ? (
            <CalendarTab />
          ) : tab === "recaps" ? (
            recapId ? <RecapView id={recapId} /> : <RecapsTab />
          ) : report ? (
            <TagReport report={report} categories={TAG_CATEGORIES} basePath="/lab/reports/tags/" descriptions={LAB_TAG_DESCRIPTIONS} />
          ) : null}
        </div>
      </ReportsProvider>
    </AppShell>
  );
}
