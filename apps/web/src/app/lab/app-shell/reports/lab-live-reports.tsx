import { Suspense } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { NoMatches } from "@/components/filters/filter-scope";
import { FilterBarPlaceholder, LiveFilterBar, LiveFilterChips, NoTradesPeriod } from "@/components/filters/live-filter-bar";
import { LIVE_REPORTS_TABS, LiveReportsView, ReportsEmpty } from "@/components/reports/live-reports-view";
import { ReportsNav } from "@/components/reports/reports-nav";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { buildFilterSpec, carriedQuery, type ParamsInput } from "@/lib/analytics/filter-params";
import { LAB_FILTER_SOURCES, LAB_FILTER_TODAY } from "@/lab/filter-data";
import { LAB_LIVE_CATEGORIES, labLiveReports } from "@/lab/reports-figures";
import { FTMO_ACCOUNT } from "@/lab/settings-data";

const SPEC = buildFilterSpec(LAB_FILTER_SOURCES);
export const LAB_LIVE_REPORTS_BASE = "/lab/app-shell/reports";

export type LabLiveTab = "performance" | "overview" | "models" | "tags" | "empty";

/**
 * The live Reports page (5C-ii) on the fixture month: the same header, tabs (Compare, Calendar and
 * Recaps hidden), view and builders as `/reports`, the URL's filters and date range applied. `empty`
 * is a brand-new account's Reports. Nothing is read.
 */
export async function LabLiveReports({ tab, category, searchParams }: { tab: LabLiveTab; category?: string; searchParams: Promise<ParamsInput> }) {
  const params = await searchParams;
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const navTab = tab === "empty" ? "performance" : tab;
  const live = tab === "empty" ? null : labLiveReports(params, tab, category);
  return (
    <AppShell active="reports" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Reports"
          slogan={tab === "empty" ? undefined : <p className="type-label text-muted-foreground">Trust the data. Execute the edge.</p>}
          dateRange=""
          controls={
            tab === "empty" ? (
              <NoTradesPeriod />
            ) : (
            <Suspense fallback={<FilterBarPlaceholder />}>
              <LiveFilterBar spec={SPEC} today={LAB_FILTER_TODAY} />
            </Suspense>
            )
          }
          chips={
            tab === "empty" ? null : (
            <Suspense fallback={null}>
              <LiveFilterChips spec={SPEC} />
            </Suspense>
            )
          }
          account={<AccountSelector accounts={options} value="all" />}
          viewMode={<ViewModeSwitch currency="USD" />}
          actions={<ReportsNav tab={navTab} category={category} basePath={LAB_LIVE_REPORTS_BASE} categories={LAB_LIVE_CATEGORIES.map(({ id, label }) => ({ id, label }))} tabs={LIVE_REPORTS_TABS} query={carriedQuery(params)} />}
        />
        {tab === "empty" ? (
          <ReportsEmpty importHref="/lab/import" addAccountHref="/lab/settings/accounts/add" hasAccount />
        ) : !live?.value || !live.body ? (
          <NoMatches />
        ) : (
          <LiveReportsView value={live.value} body={live.body} scope={live.scope} />
        )}
      </div>
    </AppShell>
  );
}
