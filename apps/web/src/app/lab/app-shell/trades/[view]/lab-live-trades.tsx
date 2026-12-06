"use client";

import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { LivePeriodsView, LiveViewTabs } from "@/components/trades/live-periods";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { ExportCsvButton } from "@/components/trades/export-csv";
import { LiveTradeTable } from "@/components/trades/live-trade-table";
import { LAB_LIST_ACCOUNT, LAB_LIST_ROWS } from "@/lab/app-shell-trades-list";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { LAB_LIVE_INSIGHTS_BY_DAY } from "@/lab/insights-live";
import { periodFigures, tradingDays, tradingWeeks } from "@/lib/trades/periods";

const HREFS = { day: "/lab/app-shell/trades/day", week: "/lab/app-shell/trades/week", table: "/lab/app-shell/trades/table" } as const;
const TZ = "Europe/London";

export function LabLiveTrades({ view }: { view: "day" | "week" | "table" }) {
  const accounts = [LAB_LIST_ACCOUNT];
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  return (
    <AppShell active="trades" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Trades" soon dateRange="" account={<AccountSelector accounts={options} value="all" />} viewMode={<ViewModeSwitch currency="USD" />} actions={<LiveViewTabs view={view} hrefs={HREFS} />} />
        {view === "table" ? (
          <div className="flex flex-col gap-2">
            <div className="flex justify-end">
              <ExportCsvButton rows={LAB_LIST_ROWS} timeZone={TZ} currencyOf={{ [FTMO_ACCOUNT.id]: "USD" }} />
            </div>
            <LiveTradeTable rows={LAB_LIST_ROWS} timeZone={TZ} currencyOf={{ [FTMO_ACCOUNT.id]: "USD" }} />
          </div>
        ) : (
        <LivePeriodsView
          view={view}
          days={tradingDays(LAB_LIST_ROWS, accounts, TZ)}
          weeks={view === "week" ? tradingWeeks(LAB_LIST_ROWS, accounts, TZ) : []}
          total={periodFigures(LAB_LIST_ROWS, accounts)}
          capped={false}
          today="2026-11-19"
          table={{ timeZone: TZ, currencyOf: { [FTMO_ACCOUNT.id]: "USD" } }}
          dayHref={HREFS.day}
          insights={LAB_LIVE_INSIGHTS_BY_DAY}
        />
        )}
      </div>
    </AppShell>
  );
}
