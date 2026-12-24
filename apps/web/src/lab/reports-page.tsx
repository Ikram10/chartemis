import { labRecapPack } from "./review-pack-data";
import { ChartColumn } from "lucide-react";
import { tableRows } from "@/lab/trades-data";
import { TimeScatters } from "@/components/reports/time-scatters";
import { LAB_DASHBOARD } from "@/lab/dashboard-figures";
import { parseRecapId } from "@/lib/reports/recaps";
import { LAB_REVIEW_WEEKS, labReviewHref } from "@/lab/review-data";
import { Suspense } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { CalendarTab } from "@/components/reports/calendar-tab";
import { CompareTab } from "@/components/reports/compare-tab";
import { ModelsReport } from "@/components/reports/models-report";
import { OverviewTab } from "@/components/reports/overview-tab";
import { PerformanceTab } from "@/components/reports/performance-tab";
import { RecapView } from "@/components/reports/recap-view";
import { RecapsTab } from "@/components/reports/recaps-tab";
import { ReportsProvider } from "@/components/reports/reports-context";
import { REPORTS_PAGE } from "@/lib/reports/tabs";
import { ExportPdfButton } from "@/components/reports/export-pdf";
import { ReportsLayout, ReportsNav, type ReportsTab } from "@/components/reports/reports-nav";
import { TagReport } from "@/components/reports/tag-report";
import { AppShell } from "@/components/shell/app-shell";
import { AccountSelector } from "@/components/accounts/account-selector";
import { FTMO_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";
import { PageHeader } from "@/components/shell/page-header";
import { TAG_CATEGORIES } from "./reports-data";
import { LAB_CALENDAR, LAB_COMPARE_SPEC, LAB_DAY_TIME, LAB_PSYCHOLOGY, LAB_PSYCHOLOGY_SAMPLE, LAB_RECAPS, LAB_RISK, LAB_GRADES, LAB_SYMBOLS, LAB_WINS_LOSSES, labCompare, labRecap } from "./reports-5d";
import { BucketReport, PsychologyReport, RiskReport, WinsLossesReport } from "@/components/reports/bucket-report";
import { ExecutionBiasCard } from "@/components/reports/execution-bias-card";
import { LAB_EXECUTION_BIAS, LAB_EXECUTION_BIAS_SAMPLE } from "./execution-stars-fixtures";
import type { ParamsInput } from "@/lib/analytics/filter-params";
import { LAB_MODELS_REPORT, LAB_REPORTS, LAB_START_BALANCE, LAB_TAG_DESCRIPTIONS, labTagReport } from "./reports-figures";
import { FILTER_CATEGORIES } from "./system-data";
import { CustomStatsReport, PivotReport, WhatIfReport } from "@/components/reports/tools";
import { labCustomStats, labPivot, labWhatIf } from "./reports-tools";

/** The Reports lab screen (design-direction §2.8) on the fixture month, through the shared builder (5C). */
/** Compare reads its groups from the URL, so it streams in behind a placeholder (Cache Components). */
async function LabCompare({ params, empty }: { params: Promise<ParamsInput>; empty: boolean }) {
  const compare = labCompare(await params, empty);
  return <CompareTab spec={LAB_COMPARE_SPEC} groups={compare.groups} sides={compare.sides} resetHref="/lab/reports/compare/empty" />;
}

/** The tools read their controls from the URL, so they stream in behind a placeholder. */
async function LabTool({ tab, params }: { tab: "what-if" | "pivot" | "custom-stats"; params: Promise<ParamsInput> }) {
  const p = await params;
  if (tab === "what-if") return <WhatIfReport view={labWhatIf(p)} />;
  if (tab === "pivot") return <PivotReport view={labPivot(p)} />;
  return <CustomStatsReport view={labCustomStats(p)} />;
}

/** A weekly recap's week in the review lab, when the lab has that week. */
const labReviewHrefFor = (id: string) => {
  const p = parseRecapId(id);
  return p?.kind === "weekly" && (LAB_REVIEW_WEEKS as readonly string[]).includes(p.from) ? labReviewHref(p.from) : null;
};

export function ReportsPage({ tab, category, recapId, compareGenerated = true, params, psychologySample = false, biasSample = false }: { tab: ReportsTab; category?: string; recapId?: string; compareGenerated?: boolean; params?: Promise<ParamsInput>; psychologySample?: boolean; biasSample?: boolean }) {
  const report = tab === "tags" && category ? labTagReport(category) : undefined;
  const recap = recapId ? labRecap(recapId) : null;
  return (
    <AppShell
      active="reports"
      now={LAB_NOW}
      collapseAtLg
      headerAccount={<AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id]} placement="header" />}
    >
      <ReportsProvider value={{ figures: LAB_REPORTS, startBalance: LAB_START_BALANCE, periodLabel: "Nov 2026", tradeHrefBase: "/lab/trade/", dayHrefBase: "/lab/trades/day#day-", dayAnchor: "dayOfMonth", exportSoon: true }}>
        <div className={REPORTS_PAGE}>
          <PageHeader
            title="Reports"
            icon={<ChartColumn />}
            context={reportsContext()}
            filterCategories={FILTER_CATEGORIES}
            dateRange="Nov 2026"
            account="FTMO 100k · Challenge"
            tools={<ExportPdfButton />}
          />
          <ReportsLayout nav={<ReportsNav tab={tab} category={category} basePath="/lab/reports" categories={TAG_CATEGORIES} />}>
          {tab === "performance" ? (
            <PerformanceTab />
          ) : tab === "overview" ? (
            <OverviewTab />
          ) : tab === "models" ? (
            <ModelsReport models={LAB_MODELS_REPORT} />
          ) : tab === "day-time" ? (
            <div className="flex flex-col gap-6">
              <BucketReport sections={LAB_DAY_TIME} />
              <TimeScatters points={LAB_DASHBOARD.scatter} trades={LAB_DASHBOARD.trades} zoneLabel="UK" />
            </div>
          ) : tab === "symbols" ? (
            <BucketReport sections={LAB_SYMBOLS} />
          ) : tab === "grades" ? (
            <BucketReport sections={LAB_GRADES} intro={<ExecutionBiasCard view={biasSample ? LAB_EXECUTION_BIAS_SAMPLE : LAB_EXECUTION_BIAS} sample />} />
          ) : tab === "risk" ? (
            <RiskReport view={LAB_RISK} />
          ) : tab === "wins-losses" ? (
            <WinsLossesReport view={LAB_WINS_LOSSES} />
          ) : tab === "psychology" ? (
            <PsychologyReport view={psychologySample ? LAB_PSYCHOLOGY_SAMPLE : LAB_PSYCHOLOGY} sample={psychologySample} closeHref="/lab/start-my-day/review" />
          ) : tab === "compare" ? (
            <Suspense fallback={<div aria-busy className="card-surface h-[480px]" />}>
              <LabCompare params={params ?? Promise.resolve({})} empty={!compareGenerated} />
            </Suspense>
          ) : tab === "what-if" || tab === "pivot" || tab === "custom-stats" ? (
            <Suspense fallback={<div aria-busy className="card-surface h-[480px]" />}>
              <LabTool tab={tab} params={params ?? Promise.resolve({})} />
            </Suspense>
          ) : tab === "calendar" ? (
            <CalendarTab view={LAB_CALENDAR} statsLabel="1–19 Nov 2026" />
          ) : tab === "recaps" ? (
            recap ? <RecapView recap={recap} reviewHref={labReviewHrefFor(recap.id)} pack={labRecapPack(recap.id)} /> : <RecapsTab recaps={LAB_RECAPS} />
          ) : report ? (
            <TagReport report={report} categories={TAG_CATEGORIES} basePath="/lab/reports/tags/" descriptions={LAB_TAG_DESCRIPTIONS} />
          ) : null}
          </ReportsLayout>
        </div>
      </ReportsProvider>
    </AppShell>
  );
}

/** The title's context line (page titles, Ikram 9 Dec 2026): the trades in view and how many are graded. */
function reportsContext(): string {
  const rows = tableRows();
  return `${rows.length} trades in view, ${rows.filter((r) => r.fixture.reviewed).length} graded`;
}
