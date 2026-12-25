"use client";

import { useState } from "react";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { MetricChart } from "./metric-chart";
import { useReports } from "./reports-context";
import { AmountText, useNetLabel, useShownAmountMode } from "./stat-parts";
import { DecisionStrip, StatsTable } from "./statistics";

const SHOWING = [
  { value: "net", label: "Net" },
  { value: "gross", label: "Gross" },
] as const;

/**
 * Performance (design-direction §2.8; it took in the Overview tab, 25 Dec 2026): the net result with the
 * figures that say whether the edge holds, two metric charts, then every other statistic once.
 * Net / Gross: gross is before costs, so it exists in $ and % only; R is always net and pips always gross.
 * It changes the lead figure and the average trade; every other amount says it is net.
 * `preview` (S5A) is passed by signed-in Reports and its lab twin; on the twin it also needs `?design=premium`.
 */
export function PerformanceTab({ preview = false }: { preview?: boolean } = {}) {
  const design = usePremiumDashboard();
  const premium = preview && design;
  const { mode } = useShownAmountMode();
  const { figures: f, periodLabel } = useReports();
  const netLabel = useNetLabel();
  const [showing, setShowing] = useState<"net" | "gross">("net");
  const grossAllowed = mode === "currency" || mode === "percent";
  const gross = showing === "gross" && grossAllowed;
  const m = f.headline;
  return (
    <div className={cn("flex flex-col gap-6", premium && "@container/perf")} data-perf-preview={premium ? "s5a" : undefined}>
      <section aria-labelledby="perf-net" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
          <div className="flex flex-col gap-1">
            <h2 id="perf-net" className="type-label text-muted-foreground">
              {gross ? "Gross result" : netLabel("Net result")} · {periodLabel}
            </h2>
            <AmountText amount={gross ? f.stats.gross : f.stats.net} className="type-kpi-hero" />
          </div>
          {/* With one month, best, lowest and average would all repeat the net above. */}
          {m && m.months > 1 ? (
            <dl className="flex flex-wrap gap-x-10 gap-y-3 pb-1.5">
              {(
                [
                  ["Best month", m.best.net, m.best.label],
                  ["Lowest month", m.lowest.net, m.lowest.label],
                  ["Average per month", m.average, `over ${m.months} months`],
                ] as const
              ).map(([label, amount, note]) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <dt className="type-label text-muted-foreground">
                    {label}
                    {gross ? " (net)" : null}
                  </dt>
                  <dd className="text-sm font-semibold">
                    <AmountText amount={amount} /> <span className="type-label font-normal text-muted-foreground">{note}</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {grossAllowed ? (
            <Select items={SHOWING} value={gross ? "gross" : "net"} onValueChange={(v) => v && setShowing(v as "net" | "gross")}>
              <SelectTrigger aria-label="Results showing" className="ml-auto h-8 w-28 self-start">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SHOWING.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
        </div>
        <DecisionStrip />
      </section>
      <div className={cn("grid grid-cols-1 gap-6", premium ? "@min-[1000px]/perf:grid-cols-2" : "xl:grid-cols-2")} data-perf-charts={premium ? "s5a" : undefined}>
        <MetricChart id="perf-chart-1" title="First chart" initial="cumulative" preview={premium} />
        <MetricChart id="perf-chart-2" title="Second chart" initial="net" preview={premium} />
      </div>
      <section aria-labelledby="perf-stats" className="card-surface flex flex-col gap-4 p-5">
        <h2 id="perf-stats" className="type-card-title">
          More statistics
        </h2>
        <StatsTable gross={gross} />
      </section>
    </div>
  );
}
