"use client";

import type { ReactNode } from "react";
import Link from "@/components/ui/link";
import { isSmallSample } from "@/components/sample-size";
import { formatPlannedR } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InfoTip } from "@/components/info-tip";
import { usePageSize } from "@/components/steps-context";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatMoney, MASK, useLots } from "@/lib/view-mode";
import { dayHref, useReports } from "./reports-context";
import { AmountText, duration, pct, PlainText, ratio, SignedRText, signedPct, useShownAmountMode, type ShownAmount } from "./stat-parts";

/**
 * One key–value row (UI upgrade P0-4, 10 Dec 2026): muted label, figure right-aligned. A short note
 * ("(net)", "(±0.1R)") stays beside the label; a longer one joins the (i) tip, never brackets in the label.
 */
function Row({ label, children, note, hint, href }: { label: string; children: ReactNode; note?: string; hint?: string; href?: string }) {
  const inline = note && note.length <= 10 ? note : undefined;
  const tipNote = note && !inline ? note.replace(/^\((.*)\)$/, "$1") : undefined;
  const tip = [tipNote && tipNote.charAt(0).toUpperCase() + tipNote.slice(1) + (/[.)]$/.test(tipNote) ? "" : "."), hint].filter(Boolean).join(" ");
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-b-0">
      <dt className="flex items-center gap-1 text-[13px] text-muted-foreground">
        {label}
        {inline ? <span className="type-label ml-0.5">{inline}</span> : null}
        {tip ? <InfoTip label={`About ${label}`} text={tip} contentClassName="max-w-64" inPage={false} /> : null}
        {tipNote ? <span className="sr-only">({tipNote})</span> : null}
      </dt>
      <dd className="text-[13px] font-medium tabular-nums">
        {href ? (
          <Link href={href} className="rounded-sm underline decoration-muted-foreground/50 underline-offset-4 outline-none hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring">
            {children}
          </Link>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

/**
 * The decision strip (V1.1 P1-3, v1-trader-review §4): the six figures that say whether the edge holds,
 * ahead of the full table. Each keeps its count; under 10 trades a figure is greyed.
 */
export function DecisionStrip() {
  const { figures: f, balanceUnread } = useReports();
  const { mode } = useShownAmountMode();
  const s = f.stats;
  const dd = f.drawdown;
  const small = isSmallSample(s.trades);
  const smallR = isSmallSample(s.expectancyTrades);
  const hidePct = mode === "privacy";
  const cells: { label: string; value: ReactNode; sub: string; hint: string }[] = [
    { label: "Expectancy", value: <SignedRText value={s.expectancyR} bySign muted={smallR} />, sub: `of ${s.expectancyTrades} with R`, hint: "Sum of net R ÷ closed trades with an R, costs included." },
    { label: "Profit factor", value: <PlainText className={small ? "text-muted-foreground" : undefined}>{ratio(s.profitFactor)}</PlainText>, sub: "won R ÷ lost R", hint: "In R, breakevens left out." },
    { label: "Win rate", value: <PlainText className={small ? "text-muted-foreground" : undefined}>{pct(s.winRatePct)}</PlainText>, sub: `${s.wins} W · ${s.breakevens} BE · ${s.losses} L`, hint: "Winning trades ÷ all trades; breakeven is ±0.1R." },
    { label: "Avg win / avg loss", value: <PlainText className={small ? "text-muted-foreground" : undefined}>{ratio(s.avgWinLossRatio)}</PlainText>, sub: "in R", hint: "Average winning R ÷ average losing R." },
    {
      label: "Max drawdown",
      value: dd ? <PlainText className={hidePct ? undefined : "text-terracotta"}>{hidePct ? MASK : signedPct(dd.maxPct)}</PlainText> : <PlainText>—</PlainText>,
      sub: dd ? `${dd.from} → ${dd.trough}` : balanceUnread ? "balance couldn't be read" : "needs one currency",
      hint: "Deepest realised fall from a peak, fill by fill, ÷ the peak.",
    },
    { label: "Trades", value: <PlainText>{String(s.trades)}</PlainText>, sub: small ? "low sample: under 10" : "in the period", hint: "Closed trades the filters select." },
  ];
  return (
    <dl aria-label="Decision figures" className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
      {cells.map((c) => (
        <div key={c.label} className="flex flex-col gap-0.5 rounded-md bg-raised px-3 py-2.5">
          <dt className="type-label flex items-center gap-1 text-muted-foreground">
            {c.label}
            <InfoTip label={`About ${c.label}`} text={c.hint} />
          </dt>
          <dd className="type-figure">{c.value}</dd>
          <dd className="type-label text-muted-foreground tabular-nums">{c.sub}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The two-column stats table under Performance (feature-parity's Overview list). The figures the hero and
 * the decision strip already give (net, expectancy, profit factor, win rate, counts) aren't repeated here.
 * `gross` switches the rows the Net/Gross switch changes; the others say "(net)".
 */
export function StatsTable({ gross = false }: { gross?: boolean }) {
  const { mode, currency } = useShownAmountMode();
  const reports = useReports();
  const { figures: f, startBalance, balanceUnread } = reports;
  const oneCurrency = startBalance !== null && currency !== "mixed" && currency !== null;
  const symbol = currency && currency !== "mixed" ? CURRENCY_SYMBOL[currency] : "$";
  // Privacy hides % of balance as well as money (Q49).
  const hidePct = mode === "privacy";
  const s = f.stats;
  const d = f.days;
  const dd = f.drawdown;
  const daily = f.dailyDrawdown;
  // Sizes in the page's own unit; never added across lots, contracts and shares (V1.2 P2-a).
  const size = usePageSize();
  const lots = useLots(size.format);
  const money = (v: number) => (mode === "privacy" ? MASK : formatMoney(v, symbol, { signed: false }));
  // Gross R averages over the trades with an R; money and pips over every trade (Phase 5A, the 4A note).
  const avgTrade: ShownAmount | null = gross ? { r: s.withR && s.gross.r !== null ? s.gross.r / s.withR : null, usd: s.gross.usd / s.trades, pips: s.gross.pips / s.trades } : s.avgTrade;
  const net = gross ? "(net)" : undefined;
  return (
    // UI upgrade PR 4 (Ikram, 10 Dec 2026): the table in four labelled groups, Result · Trades · Days ·
    // Risk, so a figure is found by what it is about; qualifiers sit in each row's (i).
    <div className="grid grid-cols-1 gap-x-10 gap-y-6 md:grid-cols-2">
      <div className="flex flex-col gap-6">
        <StatGroup title="Result">
          {gross || (mode !== "r" && mode !== "privacy") ? (
            <Row label={gross ? "Average trade, gross" : "Average trade"}>
              {avgTrade ? <AmountText amount={avgTrade} /> : "— no trades with R"}
            </Row>
          ) : null}
          <Row label="Average winning trade" note={net}>
            {s.avgWin ? <AmountText amount={s.avgWin} /> : "—"}
          </Row>
          <Row label="Average losing trade" note={net}>
            {s.avgLoss ? <AmountText amount={s.avgLoss} /> : "—"}
          </Row>
          <Row label="Largest win" note={net} href={s.largestWin ? `${reports.tradeHrefBase}${s.largestWin.id}` : undefined}>{s.largestWin ? <AmountText amount={s.largestWin.amount} /> : "—"}</Row>
          <Row label="Largest loss" note={net} href={s.largestLoss ? `${reports.tradeHrefBase}${s.largestLoss.id}` : undefined}>{s.largestLoss ? <AmountText amount={s.largestLoss.amount} /> : "—"}</Row>
          {/* Money adds up only within one currency (Q93): with mixed currencies these read "—". */}
          <Row label="Total commissions and fees">{oneCurrency ? money(s.commission) : "—"}</Row>
          <Row label="Total swap" note="(charges shown positive)">{oneCurrency ? money(s.swap) : "—"}</Row>
        </StatGroup>
        <StatGroup title="Trades">
          <Row label="Max wins in a row" hint="A breakeven trade neither extends nor breaks a run.">{s.maxConsecutiveWins}</Row>
          <Row label="Max losses in a row" hint="A breakeven trade neither extends nor breaks a run.">{s.maxConsecutiveLosses}</Row>
          <Row label="Average hold, all trades">{duration(s.avgHold.all)}</Row>
          <Row label="Average hold, winners">{duration(s.avgHold.winners)}</Row>
          <Row label="Average hold, losers">{duration(s.avgHold.losers)}</Row>
          <Row label="Average hold, breakeven (±0.1R)" hint="Scratch trades are breakeven trades: net within ±0.1R.">
            {duration(s.avgHold.breakevens)}
          </Row>
          <Row label="Longest trade">{duration(s.longestHoldMin)}</Row>
          <Row label="Long win rate" note={`(of ${s.longs})`}>
            <SideRate value={s.longWinRatePct} trades={s.longs} />
          </Row>
          <Row label="Short win rate" note={`(of ${s.shorts})`}>
            <SideRate value={s.shortWinRatePct} trades={s.shorts} />
          </Row>
          <Row label="Average daily volume">
            {size.reason ? <span className="text-muted-foreground">—<span className="type-label ml-1.5">{size.reason}</span></span> : d.avgDailyVolume === null ? "—" : <><span className="font-mono">{lots(d.avgDailyVolume)}</span> {size.units}</>}
          </Row>
        </StatGroup>
      </div>
      <div className="flex flex-col gap-6">
        <StatGroup title="Days">
          <Row label="Trading days">{d.tradingDays}</Row>
          <Row label="Day win rate" hint="Winning days ÷ trading days with a result in R. A day inside the breakeven band is not a win.">
            <PlainText>{d.dayWinRatePct === null ? "—" : `${Math.round(d.dayWinRatePct)}%`}</PlainText>
          </Row>
          <Row label="Winning days">{d.winningDays}</Row>
          <Row label="Losing days">{d.losingDays}</Row>
          <Row label="Breakeven days">{d.breakevenDays}</Row>
          {d.loggedDays !== null ? (
            <Row label="Logged days" note="(journal entries)">
              {d.loggedDays}
            </Row>
          ) : null}
          <Row label="Max winning days in a row" hint="A breakeven day (summed net within ±0.1R) neither extends nor breaks a run.">{d.maxConsecutiveWinningDays}</Row>
          <Row label="Max losing days in a row" hint="A breakeven day (summed net within ±0.1R) neither extends nor breaks a run.">{d.maxConsecutiveLosingDays}</Row>
          <Row label="Average day" note={net}>
            {d.avgDay ? <AmountText amount={d.avgDay} /> : "—"}
          </Row>
          <Row label="Average winning day" note={net}>{d.avgWinningDay ? <AmountText amount={d.avgWinningDay} /> : "—"}</Row>
          <Row label="Average losing day" note={net}>{d.avgLosingDay ? <AmountText amount={d.avgLosingDay} /> : "—"}</Row>
          <Row label="Largest winning day" note={net} href={d.bestDay ? dayHref(reports, d.bestDay.key) : undefined}>
            {d.bestDay ? <AmountText amount={d.bestDay.net} /> : "—"}
          </Row>
          <Row label="Largest losing day" note={net} href={d.worstDay ? dayHref(reports, d.worstDay.key) : undefined}>
            {d.worstDay ? <AmountText amount={d.worstDay.net} /> : "—"}
          </Row>
        </StatGroup>
        <StatGroup title="Risk">
          <Row label="Average planned R" note={`(target ÷ stop, before costs; ${s.plannedRTrades} trades with a stop)`}>
            <PlainText>{s.avgPlannedR === null ? "—" : formatPlannedR(s.avgPlannedR)}</PlainText>
          </Row>
          {dd ? (
            <>
              {/* The strip gives the % of peak equity and the dates; here it is in the unit shown. */}
              {mode === "percent" ? null : <Row
                label="Max drawdown, realised"
                note={`(${dd.from} → ${dd.trough})`}
                hint="Deepest fall of the realised balance from a peak, fill by fill: (peak − current) ÷ peak."
              >
                <AmountText amount={dd.max} />
              </Row>}
              <Row
                label="Average drawdown, realised, %"
                note={`(${dd.episodes} ${dd.episodes === 1 ? "episode" : "episodes"})`}
                hint="Mean of each episode's deepest fall; an episode runs from a new peak to the next new peak."
              >
                <PlainText className={hidePct || dd.averagePct === null ? undefined : "text-terracotta"}>{hidePct ? MASK : dd.averagePct !== null ? signedPct(dd.averagePct) : "—"}</PlainText>
              </Row>
              <Row label="Recovery factor" hint="Net result ÷ the deepest realised fall, in money.">
                <PlainText>{ratio(dd.recoveryFactor)}</PlainText>
              </Row>
            </>
          ) : (
            <Row label="Max drawdown, realised" hint={balanceUnread ? "Your balance couldn't be read. Reload the page to try again." : "Needs one currency."}>
              —
            </Row>
          )}
          {daily ? (
            <>
              <Row
                label="Max daily drawdown, realised"
                note={`(${daily.worst.label}${daily.dailyStopPct !== null ? `; daily stop ${signedPct(daily.dailyStopPct)}` : ""})`}
                hint="Worst cumulative realised net during a day ÷ that day's starting balance."
              >
                <PlainText className={hidePct ? undefined : "text-terracotta"}>{hidePct ? MASK : signedPct(daily.worst.pct)}</PlainText>
              </Row>
              <Row label="Average daily drawdown, realised" note={`(${daily.days} days)`} hint="The mean over every day with at least one closed trade, winning days included.">
                <PlainText className={cn("whitespace-nowrap", !hidePct && "text-terracotta")}>{hidePct ? MASK : signedPct(daily.averagePct)}</PlainText>
              </Row>
            </>
          ) : null}
        </StatGroup>
      </div>
    </div>
  );
}

/** A side's win rate, greyed under ~10 trades (§4). */
function SideRate({ value, trades }: { value: number | null; trades: number }) {
  const small = trades > 0 && isSmallSample(trades);
  return (
    <>
      <PlainText className={small ? "text-muted-foreground" : undefined}>{pct(value)}</PlainText>
      {small ? <span className="sr-only"> (low sample)</span> : null}
    </>
  );
}

/** One labelled group of the stats table (UI upgrade PR 4). */
function StatGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = `stats-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h3 id={id} className="type-label border-b border-border pb-1.5 font-medium text-foreground">
        {title}
      </h3>
      <dl>{children}</dl>
    </section>
  );
}
