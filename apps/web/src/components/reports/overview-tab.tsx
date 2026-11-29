"use client";

import { Info } from "lucide-react";
import { useState, type ReactNode } from "react";
import { isSmallSample } from "@/components/sample-size";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { DailyRBars } from "@/components/charts/series-charts";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, unitFor, useLots, useViewMode, type Amount } from "@/lib/view-mode";
import { cumulativeIn, dailyIn } from "@/lab/dashboard-data";
import { FIXTURE_TRADES } from "@/lab/fixtures";
import { dailyDrawdowns, dayStats, maxDrawdown, monthHeadline, reportStats } from "@/lab/reports-data";
import { AmountText, duration, PlainText, ratio, SignedRText, signedPct, useNetLabel } from "./stat-parts";

const SHOWING = [
  { value: "net", label: "Net" },
  { value: "gross", label: "Gross" },
] as const;

function Row({ label, children, note, hint }: { label: string; children: ReactNode; note?: string; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-b-0">
      <dt className="flex items-center gap-1 text-[13px] text-muted-foreground">
        {label}
        {note ? <span className="type-label ml-0.5">{note}</span> : null}
        {hint ? (
          <Tooltip>
            <TooltipTrigger aria-label={`About ${label}`} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Info aria-hidden strokeWidth={1.5} className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent className="max-w-64">{hint}</TooltipContent>
          </Tooltip>
        ) : null}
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
  const m = monthHeadline();
  const total: Amount = gross ? s.gross : s.net;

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

        <OverviewStatsTable gross={gross} />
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

/**
 * The two-column stats table (feature-parity's Overview list), shared by Overview and the
 * Calendar tab. `gross` switches the rows the Net/Gross switch changes; the others say "(net)".
 */
export function OverviewStatsTable({ gross = false }: { gross?: boolean }) {
  const mode = useViewMode((s) => s.mode);
  const s = reportStats();
  const d = dayStats();
  const dd = maxDrawdown();
  const daily = dailyDrawdowns();
  const lots = useLots();
  const money = (v: number) => (mode === "privacy" ? MASK : formatUsd(v, { signed: false }));
  const total: Amount = gross ? s.gross : s.net;
  // Gross R averages over the trades with an R; money and pips over every trade (Phase 5A, the 4A note).
  const avgTrade: Amount | null = gross ? (s.withR ? { r: s.gross.r / s.withR, usd: s.gross.usd / s.trades, pips: s.gross.pips / s.trades } : null) : s.avgTrade;
  const costs = FIXTURE_TRADES.reduce((a, t) => a + t.commission, 0);
  const netLabel = useNetLabel();
  const net = gross ? "(net)" : undefined;
  return (
      <div className="grid gap-x-10 md:grid-cols-2">
        <dl>
          <Row label={gross ? "Total gross result" : netLabel("Total result", "Total gross pips")}>
            <AmountText amount={total} />
          </Row>
          <Row label="Average daily volume">
            <span className="font-mono">{lots(d.avgDailyVolume)}</span> lots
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
          <Row label="Max wins in a row" hint="A breakeven trade neither extends nor breaks a run.">{s.maxConsecutiveWins}</Row>
          <Row label="Max losses in a row" hint="A breakeven trade neither extends nor breaks a run.">{s.maxConsecutiveLosses}</Row>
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
            {avgTrade ? <AmountText amount={avgTrade} /> : "— no trades with R"}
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
          <Row label="Max winning days in a row" hint="A breakeven day (summed net within ±0.1R) neither extends nor breaks a run.">{d.maxConsecutiveWinningDays}</Row>
          <Row label="Max losing days in a row" hint="A breakeven day (summed net within ±0.1R) neither extends nor breaks a run.">{d.maxConsecutiveLosingDays}</Row>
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
          <Row label="Average realized R" note={`(net, of ${s.expectancyTrades})`}>
            <SignedRText value={s.avgRealizedR} bySign muted={isSmallSample(s.expectancyTrades)} />
          </Row>
          <Row label="Trade expectancy" note={`(R, of ${s.expectancyTrades})`}>
            <SignedRText value={s.expectancyR} bySign muted={isSmallSample(s.expectancyTrades)} />
          </Row>
          <Row
            label="Max drawdown, realised"
            note={`(${dd.from} → ${dd.trough}${mode === "percent" ? "; of peak equity" : ""})`}
            hint="Deepest fall of the realised balance from a peak: (peak − current) ÷ peak."
          >
            {/* In % mode the one definition is ÷ peak equity, not ÷ starting balance. */}
            {mode === "percent" ? <PlainText className="text-terracotta">{signedPct(dd.maxPct)}</PlainText> : <AmountText amount={dd.max} />}
          </Row>
          <Row label="Max drawdown, realised, %" note="(of peak equity)">
            <PlainText className="text-terracotta">{signedPct(dd.maxPct)}</PlainText>
          </Row>
          <Row
            label="Average drawdown, realised, %"
            note={`(${dd.episodes.length} episodes)`}
            hint="Mean of each episode's deepest fall; an episode runs from a new peak to the next new peak."
          >
            <PlainText>{dd.average ? signedPct(dd.average.pct) : "—"}</PlainText>
          </Row>
          <Row label="Max daily drawdown, realised" note={`(${daily.max.day}; daily stop ${signedPct(daily.dailyStopPct)})`} hint="Worst cumulative realised net during a day ÷ that day's starting balance.">
            <PlainText>{signedPct(daily.max.pct)}</PlainText>
          </Row>
          <Row
            label="Average daily drawdown, realised"
            note={`(avg over ${daily.days.length} trading days)`}
            hint="Days with at least one closed trade, winning days included."
          >
            <PlainText>{signedPct(daily.averagePct)}</PlainText>
            <span className="type-label ml-2 font-normal text-muted-foreground tabular-nums">
              worst {daily.max.day} {signedPct(daily.max.pct)}
            </span>
          </Row>
          <Row label="Sharpe ratio">
            <span className="font-normal text-muted-foreground">Not in V1</span>
          </Row>
          <Row label="Sortino ratio">
            <span className="font-normal text-muted-foreground">Not in V1</span>
          </Row>
        </dl>
      </div>
  );
}
