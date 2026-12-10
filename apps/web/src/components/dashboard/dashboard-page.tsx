import { LayoutDashboard } from "lucide-react";
import { tableRows } from "@/lab/trades-data";
import { PageHeader } from "@/components/shell/page-header";
import { AppShell } from "@/components/shell/app-shell";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import { DashboardWidgets, RitualBanner } from "./dashboard";

/** "Now" for the lab: Thu 19 Nov 2026, 10:48 UK (fixtures.md). */
export const LAB_NOW = { year: 2026, month: 11, day: 19, hour: 10, minute: 48 } as const;

/** The Dashboard lab screen (design-direction §2.2), shared by /lab/dashboard and /lab/collapsed. */
export function DashboardPage({ collapsed, filtersOpen, scoresTab }: { collapsed?: boolean; filtersOpen?: boolean; scoresTab?: "discipline" | "health" }) {
  return (
    <AppShell active="dashboard" now={LAB_NOW} collapsed={collapsed}>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Dashboard"
          icon={<LayoutDashboard />}
          context={dashboardContext()}
          filterCategories={FILTER_CATEGORIES}
          filtersOpen={filtersOpen}
          dateRange="Nov 2026"
          account="FTMO 100k · Challenge"
        />
        <RitualBanner />
        <DashboardWidgets scoresTab={scoresTab} />
      </div>
    </AppShell>
  );
}

/** The title's context line (page title trial, 9 Dec 2026): the lab day and the month so far. */
function dashboardContext(): string {
  const rows = tableRows();
  const toGrade = rows.filter((r) => !r.fixture.reviewed).length;
  return `Thursday 19 November · ${rows.length} trades this month · ${toGrade} to grade`;
}
