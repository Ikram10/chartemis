import { LayoutDashboard } from "lucide-react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { tableRows } from "@/lab/trades-data";
import { PageHeader } from "@/components/shell/page-header";
import { AppShell } from "@/components/shell/app-shell";
import { FTMO_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import { DashboardWidgets, RitualBanner } from "./dashboard";

/** "Now" for the lab: Thu 19 Nov 2026, 10:48 UK (fixtures.md). */
export const LAB_NOW = { year: 2026, month: 11, day: 19, hour: 10, minute: 48 } as const;

/** The Dashboard lab screen (design-direction §2.2), shared by /lab/dashboard and /lab/collapsed. */
export function DashboardPage({ collapsed, filtersOpen, scoresTab }: { collapsed?: boolean; filtersOpen?: boolean; scoresTab?: "discipline" | "rules-vs-results" | "health" }) {
  return (
    <AppShell
      active="dashboard"
      now={LAB_NOW}
      collapsed={collapsed}
      headerAccount={<AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id]} placement="header" />}
    >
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

/** The title's context line (page titles, Ikram 9 Dec 2026): the lab day and what waits to be graded. */
function dashboardContext(): string {
  const rows = tableRows();
  const toGrade = rows.filter((r) => !r.fixture.reviewed).length;
  return `Thursday 19 November · ${toGrade} to grade`;
}
