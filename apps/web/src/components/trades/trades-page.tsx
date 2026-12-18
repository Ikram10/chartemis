import { CalendarDays } from "lucide-react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { labInsightsOfDay } from "@/lab/insights-data";
import { FTMO_ACCOUNT, LAB_SELECTOR_ACCOUNTS } from "@/lab/settings-data";
import { FILTER_CATEGORIES } from "@/lab/system-data";
import { periodStats, tableRows, tradingDays, tradingWeeks } from "@/lab/trades-data";
import { DayCard } from "./day-card";
import { TradesTableView } from "./trades-table-view";
import { MiniCalendar, MonthHero, ViewTabs, type TradesView } from "./trades-parts";
import { WeekCard } from "./week-card";

/** The Trades lab screen (design-direction §2.3) in one of its three views. */
export function TradesPage({ view, columnsOpen }: { view: TradesView; columnsOpen?: boolean }) {
  const days = tradingDays();
  return (
    <AppShell
      active="trades"
      now={LAB_NOW}
      headerAccount={<AccountSelector accounts={LAB_SELECTOR_ACCOUNTS} value={[FTMO_ACCOUNT.id]} placement="header" />}
    >
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Trades"
          icon={<CalendarDays />}
          context={`${days.length} trading days in view · ${tableRows().filter((r) => !r.fixture.reviewed).length} to grade`}
          filterCategories={FILTER_CATEGORIES}
          dateRange="Nov 2026"
          account="FTMO 100k · Challenge"
          actions={<ViewTabs view={view} />}
        />
        {view === "table" ? (
          <TradesTableView rows={tableRows()} columnsOpen={columnsOpen} />
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
            {/* The hero and calendar come first, so below the wide breakpoint they sit on top (as the live view). */}
            <aside className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:sticky xl:top-20 xl:col-start-2 xl:row-start-1 xl:grid-cols-1">
              <MonthHero stats={periodStats(tableRows().map((r) => r.fixture))} />
              <MiniCalendar days={days} />
            </aside>
            <div className="flex flex-col gap-4 xl:col-start-1 xl:row-start-1">
              {view === "day"
                ? days.map((day, i) => <DayCard key={day.day} day={day} defaultOpen={i === 0} insights={labInsightsOfDay(day.dayOfMonth)} />)
                : tradingWeeks().map((week, i) => <WeekCard key={week.monday} week={week} defaultOpen={i === 0} />)}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
