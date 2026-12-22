"use client";

import { isSmallSample, LowSamplePill, SampleSized } from "@/components/sample-size";
import { usePageSize } from "@/components/steps-context";
import { useLots } from "@/lib/view-mode";
import { useEffect, useRef, useState } from "react";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { MetricChart } from "./metric-chart";
import { dayHref, useReports } from "./reports-context";
import { AmountText, duration, Figure, pct, PlainText, ratio, SignedRText, signedPct, useNetLabel, useShownAmountMode } from "./stat-parts";

type Section = "summary" | "days" | "trades";

/**
 * Performance (design-direction §2.8, `bfdcd393`): two metric charts, then Summary / Days / Trades.
 * `preview` (S5A, docs/design/premium-reports-performance-proposal.md) is passed by signed-in Reports and its
 * lab twin; on the twin it also needs `?design=premium`. It draws the visual pass on the same figures.
 */
export function PerformanceTab({ preview = false }: { preview?: boolean } = {}) {
  const design = usePremiumDashboard();
  const premium = preview && design;
  const [section, setSection] = useState<Section>("summary");
  const picker = useRef<HTMLSelectElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!premium) return;
    const desktop = window.matchMedia("(min-width: 40rem)");
    // Some browsers blur a hidden control before dispatching the media change.
    let focused: Element | null = document.activeElement;
    const remember = (e: FocusEvent) => {
      if (e.target instanceof Element) focused = e.target;
    };
    const clear = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement && e.target.getClientRects().length) focused = null;
    };
    const transfer = () => {
      if (desktop.matches && focused === picker.current) {
        tabs.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
      } else if (!desktop.matches && tabs.current?.contains(focused)) {
        picker.current?.focus();
      }
    };
    document.addEventListener("focusin", remember);
    document.addEventListener("focusout", clear);
    desktop.addEventListener("change", transfer);
    return () => {
      document.removeEventListener("focusin", remember);
      document.removeEventListener("focusout", clear);
      desktop.removeEventListener("change", transfer);
    };
  }, [premium]);
  const reports = useReports();
  const { stats: s, days: d, drawdown: dd } = reports.figures;
  const netLabel = useNetLabel();
  const size = usePageSize();
  const lots = useLots(size.format);
  const { mode } = useShownAmountMode();
  const summaryFigures = (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
      {/* In R the average trade is the expectancy beside it, so it shows only in money, % or pips. */}
      {mode === "r" || mode === "privacy" ? null : (
        <Figure label="Average trade">
          {s.avgTrade ? <AmountText amount={s.avgTrade} /> : "— no trades with R"}
        </Figure>
      )}
      <Figure label="Profit factor" definition="Net R of the wins ÷ net R of the losses; breakevens left out.">
        <PlainText>{ratio(s.profitFactor)}</PlainText>
      </Figure>
      <Figure label="Trade expectancy" definition="Sum of net R ÷ closed trades with an R. Breakevens and all costs are included; a trade with no stop has no R and is left out.">
        <SignedRText value={s.expectancyR} bySign muted={isSmallSample(s.expectancyTrades)} />
        <span className="type-label ml-1 font-normal text-muted-foreground">of {s.expectancyTrades}</span>
      </Figure>
      <Figure label="Max drawdown, realised" definition="Deepest fall of the realised balance from a peak, fill by fill: (peak − current) ÷ peak, after costs.">
        {!dd ? "—" : mode === "percent" ? <PlainText className="text-terracotta">{signedPct(dd.maxPct)}</PlainText> : <AmountText amount={dd.max} />}
      </Figure>
      <Figure label="Win %" definition="Wins ÷ trades with an R. Breakevens (±0.1R) count in the total.">
        <PlainText>{pct(s.winRatePct)}</PlainText>
      </Figure>
      <Figure label="Avg win / avg loss" definition="Average winning trade ÷ average losing trade, in R.">
        <PlainText>{ratio(s.avgWinLossRatio)}</PlainText>
      </Figure>
      <Figure label="Day win %">
        <PlainText>{pct(d.dayWinRatePct)}</PlainText>
      </Figure>
      <Figure label="Trades">
        <span className="tabular-nums">{s.trades}</span>
      </Figure>
    </dl>
  );
  const daysFigures = (
    <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
      <Figure label="Trading days">
        <span className="tabular-nums">{d.tradingDays}</span>
      </Figure>
      <Figure label="Winning / losing / breakeven days">
        <span className="tabular-nums">
          {d.winningDays} / {d.losingDays} / {d.breakevenDays}
        </span>
      </Figure>
      <Figure label="Average day">{d.avgDay ? <AmountText amount={d.avgDay} /> : "—"}</Figure>
      <Figure label="Average daily volume">
        {size.reason ? (
          <span className="text-muted-foreground">
            —<span className="type-label ml-1.5 font-normal">{size.reason}</span>
          </span>
        ) : d.avgDailyVolume === null ? (
          "—"
        ) : (
          <>
            <span className="font-mono text-[15px] tabular-nums">{lots(d.avgDailyVolume)}</span>
            <span className="type-label ml-1 font-normal text-muted-foreground">{size.units}</span>
          </>
        )}
      </Figure>
      <Figure label="Best day" href={d.bestDay ? dayHref(reports, d.bestDay.key) : undefined}>
        {d.bestDay ? <AmountText amount={d.bestDay.net} /> : "—"}
      </Figure>
      <Figure label="Worst day" href={d.worstDay ? dayHref(reports, d.worstDay.key) : undefined}>
        {d.worstDay ? <AmountText amount={d.worstDay.net} /> : "—"}
      </Figure>
      <Figure label="Average winning day">{d.avgWinningDay ? <AmountText amount={d.avgWinningDay} /> : "—"}</Figure>
      <Figure label="Average losing day">{d.avgLosingDay ? <AmountText amount={d.avgLosingDay} /> : "—"}</Figure>
    </dl>
  );
  const tradesFigures = (
    <>
      {isSmallSample(s.longs) || isSmallSample(s.shorts) ? (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <LowSamplePill text="Long or short win rates from fewer than 10 trades are greyed." />
        </div>
      ) : null}
      <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
        <Figure label="Trades">
          <span className="tabular-nums">{s.trades}</span>
        </Figure>
        <Figure label="Largest win" href={s.largestWin ? `${reports.tradeHrefBase}${s.largestWin.id}` : undefined}>
          {s.largestWin ? <AmountText amount={s.largestWin.amount} /> : "—"}
        </Figure>
        <Figure label="Largest loss" href={s.largestLoss ? `${reports.tradeHrefBase}${s.largestLoss.id}` : undefined}>
          {s.largestLoss ? <AmountText amount={s.largestLoss.amount} /> : "—"}
        </Figure>
        <Figure label="Longest trade">
          <span className="tabular-nums">{duration(s.longestHoldMin)}</span>
        </Figure>
        <Figure label="Longs win %">
          <SampleSized trades={s.longs}>
            <PlainText>{pct(s.longWinRatePct)}</PlainText>
          </SampleSized>
        </Figure>
        <Figure label="Shorts win %">
          <SampleSized trades={s.shorts}>
            <PlainText>{pct(s.shortWinRatePct)}</PlainText>
          </SampleSized>
        </Figure>
        <Figure label="Average hold">
          <span className="tabular-nums">{duration(s.avgHold.all)}</span>
        </Figure>
        <Figure label="Max wins / losses in a row" definition="A breakeven trade neither extends nor breaks a run.">
          <span className="tabular-nums">
            {s.maxConsecutiveWins} / {s.maxConsecutiveLosses}
          </span>
        </Figure>
      </dl>
    </>
  );
  return (
    <div className={cn("flex flex-col gap-6", premium && "@container/perf")} data-perf-preview={premium ? "s5a" : undefined}>
      {/* The net result leads in its own card, as the Dashboard's hero (Ikram, 10 Dec 2026). */}
      <section aria-labelledby="perf-net" className="card-surface flex flex-wrap items-end gap-x-10 gap-y-2 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="perf-net" className="type-label text-muted-foreground">
            {netLabel("Net result")} · {reports.periodLabel}
          </h2>
          <AmountText amount={s.net} className="type-kpi-hero" />
        </div>
        <p className="type-label pb-2 tabular-nums text-muted-foreground">
          {s.trades} {s.trades === 1 ? "trade" : "trades"} · {s.wins} W / {s.breakevens} BE / {s.losses} L
        </p>
      </section>
      <div className={cn("grid grid-cols-1 gap-6", premium ? "@min-[1000px]/perf:grid-cols-2" : "xl:grid-cols-2")} data-perf-charts={premium ? "s5a" : undefined}>
        <MetricChart id="perf-chart-1" title="First chart" initial="cumulative" preview={premium} />
        <MetricChart id="perf-chart-2" title="Second chart" initial="net" preview={premium} />
      </div>
      <section aria-labelledby="perf-kpis" className="card-surface flex flex-col gap-4 p-5" data-perf-sections={premium ? "s5a" : undefined}>
        <h2 id="perf-kpis" className="sr-only">
          Key figures
        </h2>
        {premium ? (
          // S5A: Summary, Trades, Trading days (internal values unchanged), and one picker under 640px.
          <Tabs value={section} onValueChange={(v) => v && setSection(v as Section)}>
            <label className="type-label flex flex-col gap-1 text-muted-foreground sm:hidden">
              Section
              <select
                ref={picker}
                value={section}
                onChange={(e) => setSection(e.target.value as Section)}
                className="h-11 rounded-md border border-input bg-surface px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="summary">Summary</option>
                <option value="trades">Trades</option>
                <option value="days">Trading days</option>
              </select>
            </label>
            <TabsList ref={tabs} variant="line" className="h-11 max-sm:hidden">
              <TabsTrigger value="summary" className="h-11 min-h-11">
                Summary
              </TabsTrigger>
              <TabsTrigger value="trades" className="h-11 min-h-11">
                Trades
              </TabsTrigger>
              <TabsTrigger value="days" className="h-11 min-h-11">
                Trading days
              </TabsTrigger>
            </TabsList>
            <TabsContent value="summary" className="pt-4">
              {summaryFigures}
            </TabsContent>
            <TabsContent value="trades" className="pt-4">
              {tradesFigures}
            </TabsContent>
            <TabsContent value="days" className="pt-4">
              {daysFigures}
            </TabsContent>
          </Tabs>
        ) : (
        <Tabs defaultValue="summary">
          <TabsList>
            <TabsTrigger value="summary">Summary</TabsTrigger>
            <TabsTrigger value="days">Days</TabsTrigger>
            <TabsTrigger value="trades">Trades</TabsTrigger>
          </TabsList>
          <TabsContent value="summary" className="pt-4">
            {summaryFigures}
          </TabsContent>
          <TabsContent value="days" className="pt-4">
            {daysFigures}
          </TabsContent>
          <TabsContent value="trades" className="pt-4">
            {tradesFigures}
          </TabsContent>
        </Tabs>
        )}
      </section>
    </div>
  );
}
