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

export function LabLiveTrades({ view, mixed = false }: { view: "day" | "week" | "table"; mixed?: boolean }) {
  // `mixed` (V1.2 P0-2): the 18 Nov trade reads as a future (contracts, ticks), so its week mixes units and steps.
  const rows = mixed ? LAB_LIST_ROWS.map((r) => (r.openedAt.startsWith("2026-11-18") ? { ...r, sizeUnit: "contract", stepName: "tick" } : r)) : LAB_LIST_ROWS;
  const accounts = [LAB_LIST_ACCOUNT];
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  return (
    <AppShell active="trades" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader title="Trades" soon dateRange="" account={<AccountSelector accounts={options} value="all" />} viewMode={<ViewModeSwitch currency="USD" />} actions={<LiveViewTabs view={view} hrefs={HREFS} />} />
        {view === "table" ? (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="type-label tabular-nums text-muted-foreground">{LAB_LIST_ROWS.length} trades</p>
              <span className="ml-auto" />
              <ExportCsvButton rows={LAB_LIST_ROWS} timeZone={TZ} currencyOf={{ [FTMO_ACCOUNT.id]: "USD" }} />
            </div>
            <LiveTradeTable rows={LAB_LIST_ROWS} timeZone={TZ} currencyOf={{ [FTMO_ACCOUNT.id]: "USD" }} />
          </div>
        ) : (
        <LivePeriodsView
          view={view}
          days={tradingDays(rows, accounts, TZ)}
          weeks={view === "week" ? tradingWeeks(rows, accounts, TZ) : []}
          total={periodFigures(rows, accounts)}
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
