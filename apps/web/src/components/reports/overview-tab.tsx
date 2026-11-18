"use client";

import { useState, type ReactNode } from "react";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { DailyRBars } from "@/components/charts/series-charts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, unitFor, useViewMode, type Amount } from "@/lib/view-mode";
import { cumulativeIn, dailyIn } from "@/lab/dashboard-data";
import { FIXTURE_TRADES } from "@/lab/fixtures";
import { dayStats, maxDrawdown, monthHeadline, reportStats } from "@/lab/reports-data";
import { AmountText, duration, PlainText, ratio, SignedRText, signedPct, useNetLabel } from "./stat-parts";

const SHOWING = [
  { value: "net", label: "Net" },
  { value: "gross", label: "Gross" },
] as const;

function Row({ label, children, note }: { label: string; children: ReactNode; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-b-0">
      <dt className="text-[13px] text-muted-foreground">
        {label}
        {note ? <span className="type-label ml-1.5">{note}</span> : null}
      </dt>
      <dd className="text-[13px] font-medium tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * Overview (design-direction §2.8, `f85bfe22`): best and lowest month, the two-column stats table
 * (feature-parity's Overview list; Sharpe and Sortino wait for a definition) and the two charts.
 * Net / Gross: gross is before costs, so it exists in $ and pips only; R is always net.
 */
export function OverviewTab() {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const [showing, setShowing] = useState<"net" | "gross">("net");
  const grossAllowed = mode === "currency" || mode === "pips" || mode === "percent";
  const gross = showing === "gross" && grossAllowed;
  const s = reportStats();
  const d = dayStats();
  const dd = maxDrawdown();
  const m = monthHeadline();
  const money = (v: number) => (mode === "privacy" ? MASK : formatUsd(v, { signed: false }));
  const total: Amount = gross ? s.gross : s.net;
  const avgTrade: Amount = gross ? { r: s.gross.r / s.trades, usd: s.gross.usd / s.trades, pips: s.gross.pips / s.trades } : s.avgTrade;
  const costs = FIXTURE_TRADES.reduce((a, t) => a + t.commission, 0);
  const netLabel = useNetLabel();
  /** While Gross is on, every row it does not change says it is still net. */
  const net = gross ? "(net)" : undefined;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="type-micro text-muted-foreground">Results showing</p>
        <Select items={SHOWING} value={gross ? "gross" : "net"} onValueChange={(v) => v && setShowing(v as "net" | "gross")} disabled={!grossAllowed}>
          <SelectTrigger aria-label="Results showing" className="h-8 w-28">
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
        {!grossAllowed ? <p className="type-label text-muted-foreground">R is always net of costs; gross is shown in $, % and pips.</p> : null}
      </div>

      <section aria-labelledby="your-stats" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
          <div className="flex flex-col gap-1">
            <h2 id="your-stats" className="type-label text-muted-foreground">
              {gross ? "Gross result" : mode === "pips" ? "Gross pips" : "Net result"} · Nov 2026
            </h2>
            <AmountText amount={total} className="type-kpi-hero" />
          </div>
          <dl className="flex flex-wrap gap-x-10 gap-y-3 pb-1.5">
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Best month</dt>
              <dd className="text-sm font-semibold">
                <AmountText amount={m.best.net} /> <span className="type-label font-normal text-muted-foreground">{m.best.label}</span>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Lowest month</dt>
              <dd className="text-sm font-semibold">
                <AmountText amount={m.lowest.net} /> <span className="type-label font-normal text-muted-foreground">{m.lowest.label}</span>
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">Average per month</dt>
              <dd className="text-sm font-semibold">
                <AmountText amount={m.average} /> <span className="type-label font-normal text-muted-foreground">over {m.months} month</span>
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid gap-x-10 md:grid-cols-2">
          <dl>
            <Row label={gross ? "Total gross result" : netLabel("Total result", "Total gross pips")}>
              <AmountText amount={total} />
            </Row>
            <Row label="Average daily volume">
              <span className="font-mono">{d.avgDailyVolume.toFixed(2)}</span> lots
            </Row>
            <Row label="Average winning trade" note={net}>
              <AmountText amount={s.avgWin} />
            </Row>
            <Row label="Average losing trade" note={net}>
              <AmountText amount={s.avgLoss} />
            </Row>
            <Row label="Total trades">{s.trades}</Row>
            <Row label="Winning trades">{s.wins}</Row>
            <Row label="Losing trades">{s.losses}</Row>
            <Row label="Breakeven trades" note="(±0.1R)">
              {s.breakevens}
            </Row>
            <Row label="Max wins in a row">{s.maxConsecutiveWins}</Row>
            <Row label="Max losses in a row">{s.maxConsecutiveLosses}</Row>
            <Row label="Total commissions ($)">{money(costs)}</Row>
            <Row label="Total fees ($)" note="none in the import">
              {money(0)}
            </Row>
            <Row label="Total swap ($)">{money(0)}</Row>
            <Row label="Largest win" note={net}>{s.largestWin ? <AmountText amount={{ r: s.largestWin.r, usd: s.largestWin.net, pips: s.largestWin.pips }} /> : "—"}</Row>
            <Row label="Largest loss" note={net}>{s.largestLoss ? <AmountText amount={{ r: s.largestLoss.r, usd: s.largestLoss.net, pips: s.largestLoss.pips }} /> : "—"}</Row>
            <Row label="Average hold, all trades">{duration(s.avgHold.all)}</Row>
            <Row label="Average hold, winners">{duration(s.avgHold.winners)}</Row>
            <Row label="Average hold, losers">{duration(s.avgHold.losers)}</Row>
            <Row label="Average hold, breakeven trades" note="(±0.1R)">
              {duration(s.avgHold.breakevens)}
            </Row>
            <Row label={gross ? "Average trade, gross" : "Average trade"}>
              <AmountText amount={avgTrade} />
            </Row>
            <Row label="Profit factor" note="(R, breakevens left out)">
              <PlainText>{ratio(s.profitFactor)}</PlainText>
            </Row>
          </dl>
          <dl>
            <Row label="Open trades">0</Row>
            <Row label="Trading days">{d.tradingDays}</Row>
            <Row label="Winning days">{d.winningDays}</Row>
            <Row label="Losing days">{d.losingDays}</Row>
            <Row label="Breakeven days">{d.breakevenDays}</Row>
            <Row label="Logged days" note="(journal entries)">
              {d.loggedDays}
            </Row>
            <Row label="Max winning days in a row">{d.maxConsecutiveWinningDays}</Row>
            <Row label="Max losing days in a row">{d.maxConsecutiveLosingDays}</Row>
            <Row label="Average day" note={net}>
              <AmountText amount={d.avgDay} />
            </Row>
            <Row label="Average winning day" note={net}>{d.avgWinningDay ? <AmountText amount={d.avgWinningDay} /> : "—"}</Row>
            <Row label="Average losing day" note={net}>{d.avgLosingDay ? <AmountText amount={d.avgLosingDay} /> : "—"}</Row>
            <Row label="Largest winning day" note={net}>
              <AmountText amount={d.bestDay.net} />
            </Row>
            <Row label="Largest losing day" note={net}>
              <AmountText amount={d.worstDay.net} />
            </Row>
            <Row label="Average planned R" note={`(target ÷ stop, before costs; ${s.plannedRTrades} trades with a stop)`}>
              <PlainText>{s.avgPlannedR === null ? "—" : `${s.avgPlannedR.toFixed(2)}R`}</PlainText>
            </Row>
            <Row label="Average realized R" note="(net)">
              <SignedRText value={s.avgRealizedR} />
            </Row>
            <Row label="Trade expectancy" note="(R)">
              <SignedRText value={s.expectancyR} />
            </Row>
            <Row label="Max drawdown" note={`(${dd.from} → ${dd.to}${mode === "percent" ? "; of starting balance" : ""})`}>
              <AmountText amount={dd.max} />
            </Row>
            <Row label="Max drawdown, %" note="(of the peak before it)">
              <PlainText className="text-terracotta">{signedPct(dd.maxPct)}</PlainText>
            </Row>
            <Row label="Average drawdown">
              <span className="font-normal text-muted-foreground">Needs a definition</span>
            </Row>
          </dl>
        </div>
      </section>

      <div className={cn("grid gap-6 xl:grid-cols-2")}>
        <section aria-labelledby="ov-cum" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="ov-cum" className="type-card-title">
            Cumulative result
          </h2>
          <CumulativeRChart data={cumulativeIn(mode)} unit={unit} className="h-[260px]" />
        </section>
        <section aria-labelledby="ov-daily" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="ov-daily" className="type-card-title">
            Daily result
          </h2>
          <DailyRBars data={dailyIn(mode)} unit={unit} className="h-[260px]" />
        </section>
      </div>
    </div>
  );
}
