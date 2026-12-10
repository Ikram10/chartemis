"use client";

import { TradeDurationScatter, TradeTimeScatter } from "@/components/charts/series-charts";
import { DashboardCard } from "@/components/dashboard/dashboard-card";
import type { DashScatterPoint } from "@/lib/dashboard/figures";

/**
 * Each trade's result by its open time and by how long it was open, in R (UI upgrade PR 2, Ikram
 * 10 Dec 2026: moved off the Dashboard to Reports → Day & time). Trades with no R aren't plotted.
 */
export function TimeScatters({ points, trades, zoneLabel }: { points: readonly DashScatterPoint[]; trades: number; zoneLabel: string }) {
  const data = points.map((p) => ({ label: p.label, hour: p.hour, minutes: p.minutes, r: p.r, value: p.r }));
  const note = points.length < trades ? `${points.length} of ${trades} trades have an R; the others aren't plotted.` : null;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <DashboardCard id="trade-time" title="Result by open time" definition={`Each trade's net R by the time it opened (${zoneLabel}).`}>
        {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
        <TradeTimeScatter data={data} />
      </DashboardCard>
      <DashboardCard id="trade-duration" title="Result by time held" definition="Each trade's net R by how long it was open.">
        {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
        <TradeDurationScatter data={data} />
      </DashboardCard>
    </div>
  );
}
