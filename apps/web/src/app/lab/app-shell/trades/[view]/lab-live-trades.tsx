"use client";

import type { Instrument } from "@chartemis/core";
import { AccountSelector } from "@/components/accounts/account-selector";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { StepsProvider } from "@/components/steps-context";
import { LivePeriodsView, LiveViewTabs } from "@/components/trades/live-periods";
import { LiveTradesPanel } from "@/components/trades/live-trade-table";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { LAB_LIST_ACCOUNT, LAB_LIST_ROWS, LAB_LIST_SLUG } from "@/lab/app-shell-trades-list";
import { LiveFilterChips } from "@/components/filters/live-filter-bar";
import { buildFilterSpec } from "@/lib/analytics/filter-params";
import { LAB_FILTER_SOURCES } from "@/lab/filter-data";
import { Suspense } from "react";
import { LAB_LIVE_INSIGHTS_BY_DAY } from "@/lab/insights-live";
import { FTMO_ACCOUNT } from "@/lab/settings-data";
import { pageSteps } from "@/lib/steps";
import { periodFigures, tradingDays, tradingWeeks } from "@/lib/trades/periods";

const HREFS = { day: "/lab/app-shell/trades/day", week: "/lab/app-shell/trades/week", table: "/lab/app-shell/trades/table" } as const;
const TZ = "Europe/London";
const SPEC = buildFilterSpec(LAB_FILTER_SOURCES);

export function LabLiveTrades({ view, mixed = false, only }: { view: "day" | "week" | "table"; mixed?: boolean; /** Lab trade ids the URL's filters leave (N05); absent: every trade. */ only?: readonly string[] }) {
  // `mixed` (V1.2 P0-2): the 18 Nov trade reads as a future (contracts, ticks), so its week mixes units and steps.
  const all = mixed ? LAB_LIST_ROWS.map((r) => (r.openedAt.startsWith("2026-11-18") ? { ...r, sizeUnit: "contract", stepName: "tick" } : r)) : LAB_LIST_ROWS;
  const rows = only ? all.filter((r) => only.includes(LAB_LIST_SLUG.get(r.id) ?? "")) : all;
  const accounts = [LAB_LIST_ACCOUNT];
  const options = [FTMO_ACCOUNT].map(({ id, name, currency, status }) => ({ id, name, currency, status }));
  const steps = pageSteps(
    rows.map((r) => ({
      stepName: (r.stepName ?? null) as Instrument["stepName"] | null,
      sizeUnit: (r.sizeUnit ?? null) as Instrument["unit"] | null,
    })),
  );
  const currencyOf = { [FTMO_ACCOUNT.id]: "USD" };
  const startBalanceOf = { [FTMO_ACCOUNT.id]: LAB_LIST_ACCOUNT.startBalance };
  return (
    <AppShell active="trades" variant="app" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <PageHeader
          title="Trades"
          soon
          dateRange=""
          account={<AccountSelector accounts={options} value="all" />}
          viewMode={<ViewModeSwitch currency="USD" steps={steps} />}
          actions={<LiveViewTabs view={view} hrefs={HREFS} />}
          chips={
            only ? (
              <Suspense fallback={null}>
                <LiveFilterChips spec={SPEC} />
              </Suspense>
            ) : null
          }
        />
        <StepsProvider value={steps}>
          {view === "table" ? (
            <LiveTradesPanel
              rows={rows}
              timeZone={TZ}
              currencyOf={currencyOf}
              startBalanceOf={startBalanceOf}
              gradeBasePath="/lab/grade"
            />
          ) : (
            <LivePeriodsView
              view={view}
              days={tradingDays(rows, accounts, TZ)}
              weeks={view === "week" ? tradingWeeks(rows, accounts, TZ) : []}
              total={periodFigures(rows, accounts)}
              capped={false}
              today="2026-11-19"
              table={{ timeZone: TZ, currencyOf, startBalanceOf }}
              dayHref={HREFS.day}
              insights={LAB_LIVE_INSIGHTS_BY_DAY}
            />
          )}
        </StepsProvider>
      </div>
    </AppShell>
  );
}
