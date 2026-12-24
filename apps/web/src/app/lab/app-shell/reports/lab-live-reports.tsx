import { LAB_VIEWS } from "@/lib/views/types";
import { Suspense } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { NoMatches } from "@/components/filters/filter-scope";
import { FilterBarPlaceholder, LiveFilterBar, LiveFilterChips, NoTradesPeriod } from "@/components/filters/live-filter-bar";
import { LIVE_REPORTS_TABS, LiveReportsView, ReportsEmpty } from "@/components/reports/live-reports-view";
import { REPORTS_PAGE } from "@/lib/reports/tabs";
import { ExportPdfButton } from "@/components/reports/export-pdf";
import { ReportsLayout, ReportsNav } from "@/components/reports/reports-nav";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { buildFilterSpec, carriedQuery, type ParamsInput } from "@/lib/analytics/filter-params";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "@/lab/filter-data";
import { LAB_LIVE_CATEGORIES, labLiveReports, type LabLiveReportsTab } from "@/lab/reports-figures";
import { FTMO_ACCOUNT, toSelectorAccount } from "@/lab/settings-data";
import { EvidenceLinks } from "@/components/evidence/cost-button";
import { EvidenceSheet } from "@/components/evidence/evidence-sheet";
import { LAB_MISTAKE_IDS, labEvidenceView } from "@/lab/evidence-data";

const SPEC = buildFilterSpec(LAB_FILTER_SOURCES);
export const LAB_LIVE_REPORTS_BASE = "/lab/app-shell/reports";

export type LabLiveTab = LabLiveReportsTab | "empty";

/**
 * The live Reports page (5C-ii) on the fixture month: the same header, tabs (Compare, Calendar and
 * Recaps hidden), view and builders as `/reports`, the URL's filters and date range applied. `empty`
 * is a brand-new account's Reports. Nothing is read.
 */
export async function LabLiveReports({ tab, category, searchParams }: { tab: LabLiveTab; category?: string; searchParams: Promise<ParamsInput> }) {
  const params = await searchParams;
  const options = [FTMO_ACCOUNT].map(toSelectorAccount);
  const selector = <AccountSelector accounts={options} value="all" placement="header" />;
  const navTab = tab === "empty" ? "performance" : tab;
  const live = tab === "empty" ? null : labLiveReports(params, tab, category);
  // Compare and Recaps choose their own trades: no header filters there, as on /reports.
  const own = tab === "compare" || tab === "recaps";
  return (
    <AppShell active="reports" variant="app" now={LAB_NOW} collapseAtLg headerAccount={selector}>
      <div className={REPORTS_PAGE}>
        <PageHeader
          title="Reports"
          dateRange=""
          soon={own}
          period={tab === "compare" ? "Each group has its own dates" : tab === "recaps" ? "Each recap covers its own week or month" : undefined}
          controls={
            own ? undefined : tab === "empty" ? (
              <NoTradesPeriod />
            ) : (
            <Suspense fallback={<FilterBarPlaceholder />}>
              <LiveFilterBar spec={SPEC} today={LAB_FILTER_TODAY} noRange={tab === "calendar"} views={{ screen: "reports", initial: LAB_VIEWS, local: true }} />
            </Suspense>
            )
          }
          chips={
            tab === "empty" || own ? null : (
            <Suspense fallback={null}>
              <LiveFilterChips spec={SPEC} />
            </Suspense>
            )
          }
          account={selector}
          viewMode={<ViewModeSwitch currency="USD" />}
          tools={<ExportPdfButton />}
        />
        <ReportsLayout nav={<ReportsNav tab={navTab} category={category} basePath={LAB_LIVE_REPORTS_BASE} categories={LAB_LIVE_CATEGORIES.map(({ id, label }) => ({ id, label }))} tabs={LIVE_REPORTS_TABS} query={carriedQuery(params)} />}>
          {tab === "empty" ? (
            <ReportsEmpty importHref="/lab/import" addAccountHref="/lab/settings/accounts/add" hasAccount />
          ) : !live?.value || !live.body ? (
            <NoMatches />
          ) : (
            <EvidenceLinks mistakeIds={LAB_MISTAKE_IDS}>
              <LiveReportsView value={live.value} body={live.body} scope={live.scope} performancePreview={tab === "performance"} />
              {tab === "models" || (tab === "tags" && category === "mistakes") ? <EvidenceSheet view={labEvidenceView(params)} /> : null}
            </EvidenceLinks>
          )}
        </ReportsLayout>
      </div>
    </AppShell>
  );
}
