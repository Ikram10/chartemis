"use client";

import { useId, useMemo } from "react";
import { ProfitBeam, TwoBar, WinSplit } from "@/components/charts/kpi-visuals";
import { InfoTip } from "@/components/info-tip";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { StatWidget } from "@/components/stat-widget";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { formatR } from "@/lib/format";
import { formatMoney, grossStepsLabel, unitFor, unitIn, useShownMode, type ViewMode } from "@/lib/view-mode";
import { usePageSteps } from "@/components/steps-context";

/** The Dashboard's first row on real trades, already worked out on the server (core stats, nullable R). */
export interface KpiFigures {
  readonly trades: number;
  /** Trades with an R: the base of every R and result figure. */
  readonly withR: number;
  readonly netR: number | null;
  /** Null when the accounts use different currencies (Q93): money is never added across them. */
  readonly netMoney: number | null;
  /** Net money ÷ the accounts' base balance, in %; null when money is. */
  readonly netPct: number | null;
  /** Gross pips over every trade (before costs). */
  readonly grossPips: number | null;
  readonly currency: Currency | null;
  readonly winRatePct: number | null;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly profitFactor: number | null;
  /** The wins' summed net R and the losses' (positive), for the profit factor's ring. */
  readonly grossWinR: number;
  readonly grossLossR: number;
  /** Average net R per closed trade with R (Decision D2 / P1-5; sum(net R) ÷ closed trades with R). */
  readonly expectancyR: number | null;
  readonly dayWinPct: number | null;
  readonly days: number;
  readonly dayWins: number;
  readonly dayBreakevens: number;
  readonly dayLosses: number;
  /** The breakeven band a day's summed net R was judged against. */
  readonly dayBreakevenR: number;
  readonly avgWinR: number | null;
  readonly avgLossR: number | null;
}

/** The five cards' labels and definitions, shared by the row before any trade and the live row. */
export const KPI_DEFS = {
  net: "Net of commission, fees and swap. R adds up trades with an R; a trade with no stop counts in money only.",
  winRate: "Wins over trades with a result. A trade inside the account's breakeven band (±0.1R by default) is not a win.",
  profitFactor: "Net R of the wins ÷ net R of the losses, from unrounded R. Breakevens are left out.",
  expectancy: "Average net R per closed trade (sum of net R ÷ trades with R), after commission, fees and swap. Breakevens are included; trades with no stop are left out.",
  avg: "Average winning trade ÷ average losing trade, in R after costs.",
} as const;

export const KPI_LABELS = ["Net R", "Trade win %", "Profit factor", "Expectancy", "Avg win / avg loss"] as const;

const NET_LABEL: Record<ViewMode, string> = {
  r: "Net R",
  currency: "Net P&L",
  percent: "Net return",
  pips: "Gross pips",
  privacy: "Net R",
};

/** A card with no figure yet, shaped like `StatWidget` so the row doesn't shift when figures arrive. */
export function EmptyStat({
  label,
  definition,
  why,
  detail,
  compact = false,
}: {
  label: string;
  definition: string;
  why: string;
  detail?: string;
  compact?: boolean;
}) {
  if (compact) {
    return (
      <section aria-label={label} data-kpi-card="v4a" className="card-surface grid grid-cols-1 content-start gap-y-1 px-[18px] py-3">
        <header className="flex items-center gap-1.5">
          <h3 className="type-label text-muted-foreground">{label}</h3>
          <InfoTip label={`What is ${label}?`} text={definition} inPage={false} />
        </header>
        <p className="type-kpi tabular-nums text-muted-foreground">
          —<span className="sr-only"> {why}</span>
        </p>
        <p className="type-label min-h-[18px] break-words text-muted-foreground">{detail}</p>
      </section>
    );
  }
  return (
    <section aria-label={label} className="card-surface grid min-h-[116px] grid-cols-[1fr_auto] content-start gap-x-4 gap-y-2 p-5 max-sm:grid-cols-1 max-sm:p-4">
      <header className="col-span-full flex items-center gap-1.5">
        <h3 className="type-label whitespace-nowrap text-muted-foreground">{label}</h3>
        <InfoTip label={`What is ${label}?`} text={definition} inPage={false} />
      </header>
      <p className="type-kpi col-start-1 row-start-2 tabular-nums text-muted-foreground max-sm:text-2xl">
        —<span className="sr-only"> {why}</span>
      </p>
      <p className="type-label col-start-1 row-start-3 min-h-[18px] whitespace-nowrap text-muted-foreground max-sm:whitespace-normal">{detail}</p>
    </section>
  );
}

/** Coloured by the sign as displayed (Q76): +0.004R shows "+0.00R" and has no colour. */
const resultBySign = (v: number, digits: number): "win" | "loss" | undefined => {
  const shown = Number(v.toFixed(digits));
  return shown > 0 ? "win" : shown < 0 ? "loss" : undefined;
};

/**
 * The KPI row's layout (design refresh, Ikram 8 Dec 2026). Below `lg`, Net across two columns over
 * a 2×2 of the others; from `lg`, Net a tall card on the left beside that 2×2; from 1440px one row
 * of five, Net a little wider.
 */
export const KPI_GRID =
  "grid grid-cols-2 gap-3 sm:gap-6 max-lg:[&>*:first-child]:col-span-2 lg:max-xl:grid-cols-3 lg:max-xl:gap-4 xl:max-[1440px]:grid-cols-[minmax(0,1.25fr)_repeat(2,minmax(0,1fr))] lg:max-[1440px]:[&>*:first-child]:row-span-2 lg:max-[1440px]:[&>*:first-child]:content-center min-[1440px]:max-2xl:grid-cols-5 2xl:grid-cols-[1.25fr_repeat(4,minmax(0,1fr))]";
const GRID = KPI_GRID;

/**
 * V4A KPI grid driven strictly by available content width (`@container`):
 * - < 300px: 1 column stacked, 12px gap
 * - 300px–559px (a phone): Net on its own row, then the other four 2×2 (design-direction §2.2)
 * - 560px–1079px: 2 columns, 16px gap, Net R spanning both, 144px desktop target
 * - >= 1080px: 5 equal columns, 16px gap, 144px desktop target
 */
export const KPI_GRID_V4A =
  "grid grid-cols-1 gap-3 @[300px]:grid-cols-2 @[300px]:[&>*:first-child]:col-span-2 @[560px]:gap-4 @[560px]:[&>[data-kpi-card]]:min-h-[144px] @[1080px]:grid-cols-5 @[1080px]:[&>*:first-child]:col-span-1";

/** The row before any trade: every figure "—", never 0, each with its definition (3B). */
export function EmptyKpiRow() {
  const premiumDashboard = usePremiumDashboard();
  const headingId = useId();
  const defs = [KPI_DEFS.net, KPI_DEFS.winRate, KPI_DEFS.profitFactor, KPI_DEFS.expectancy, KPI_DEFS.avg];
  const cards = KPI_LABELS.map((label, i) => (
    <EmptyStat key={label} label={label} definition={defs[i]!} why="no data yet" compact={premiumDashboard} />
  ));
  if (premiumDashboard) {
    return (
      <section aria-labelledby={headingId} className="@container">
        <h2 id={headingId} className="sr-only">
          Key figures
        </h2>
        <div data-kpi-grid="v4a" className={KPI_GRID_V4A}>
          {cards}
        </div>
      </section>
    );
  }
  return <div className={GRID}>{cards}</div>;
}

/**
 * The five KPI cards on real trades (design-direction §2.2, Phase 4B-iii-a), built like the lab's
 * `KpiRow`: the net figure is the screen's hero; win rates carry the W/BE/L split, profit factor
 * its beam and the averages their two bars. The net follows the view mode: money and % only when
 * the accounts share a currency (Q93), pips gross; ratios stay in R. A figure with no trades behind
 * it is "—", never 0.
 */
export function LiveKpis({ k }: { k: KpiFigures }) {
  const premiumDashboard = usePremiumDashboard();
  const headingId = useId();
  // With accounts in different currencies the money view shows R, as the switch does (Q93).
  const mode = useShownMode(k.currency === null);
  const r = useMemo(() => unitFor("r"), []);
  const pct = useMemo(() => unitFor("percent"), []);
  // The page's own step words (V1.2 P2-a); with steps mixed the pips view shows R (`useShownMode`).
  const step = usePageSteps().step;
  const pips = useMemo(() => unitIn("pips", step), [step]);
  const label = (m: ViewMode) => (m === "pips" ? grossStepsLabel(step) : NET_LABEL[m]);
  const money = useMemo(() => (k.currency ? (v: number) => formatMoney(v, CURRENCY_SYMBOL[k.currency!]) : null), [k.currency]);
  // A figure that leaves trades with no R out says how many it used (feature-parity, nullable R).
  const ofR = k.withR < k.trades ? `of ${k.withR} with R` : undefined;
  const plural = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

  // The net in the mode chosen; a mode that can't be shown (mixed currencies) says why.
  const net: { value: number | null; format: (v: number) => string; digits: number; why: string } =
    mode === "currency"
      ? { value: money ? k.netMoney : null, format: money ?? r.full, digits: 2, why: "accounts in different currencies" }
      : mode === "percent"
        ? { value: k.netPct, format: pct.full, digits: 2, why: "accounts in different currencies" }
        : mode === "pips"
          ? { value: k.grossPips, format: pips.full, digits: 1, why: "no trades" }
          : { value: k.netR, format: r.full, digits: 2, why: "no trades with R" };
  const netDetail = [plural(k.trades, "trade"), mode !== "currency" && mode !== "percent" && mode !== "pips" && k.withR < k.trades ? `${k.withR} with R` : null]
    .filter(Boolean)
    .join(" · ");
  // Decision D2 (P1-5): secondary Net $ / % readout inside the Net R hero card; strictly omitted in privacy mode.
  const netSecondary = (() => {
    if (mode === "privacy") return undefined;
    if (mode === "r") {
      const parts = [money && k.netMoney !== null ? money(k.netMoney) : null, k.netPct !== null ? pct.full(k.netPct) : null].filter(Boolean);
      return parts.length ? parts.join(" · ") : undefined;
    }
    if (mode === "currency") {
      const parts = [k.netR !== null ? r.full(k.netR) : null, k.netPct !== null ? pct.full(k.netPct) : null].filter(Boolean);
      return parts.length ? parts.join(" · ") : undefined;
    }
    if (mode === "percent") {
      const parts = [k.netR !== null ? r.full(k.netR) : null, money && k.netMoney !== null ? money(k.netMoney) : null].filter(Boolean);
      return parts.length ? parts.join(" · ") : undefined;
    }
    if (mode === "pips") {
      return k.netR !== null ? r.full(k.netR) : undefined;
    }
    return undefined;
  })();
  const ratio = k.avgWinR !== null && k.avgLossR !== null && k.avgLossR !== 0 ? k.avgWinR / Math.abs(k.avgLossR) : null;

  const cards = (
    <>
      {net.value === null ? (
        <EmptyStat label={label(mode)} definition={KPI_DEFS.net} why={net.why} detail={netDetail} compact={premiumDashboard} />
      ) : (
        <StatWidget
          label={label(mode)}
          value={net.value}
          format={net.format}
          hero
          compact={premiumDashboard}
          result={resultBySign(net.value, net.digits)}
          definition={mode === "pips" ? `Sum of every trade's price move, in ${step ?? "pip"}s, before costs. Not net: R and money include commission, fees and swap.` : KPI_DEFS.net}
          secondary={netSecondary}
          detail={netDetail}
        />
      )}
      {k.winRatePct === null ? (
        <EmptyStat label="Trade win %" definition={KPI_DEFS.winRate} why="no trades with R" compact={premiumDashboard} />
      ) : (
        <StatWidget
          label="Trade win %"
          value={Math.round(k.winRatePct)}
          format="percent"
          compact={premiumDashboard}
          visualLayout="below"
          definition={KPI_DEFS.winRate}
          detail={ofR}
          visual={<WinSplit wins={k.wins} breakevens={k.breakevens} losses={k.losses} className={premiumDashboard ? "w-full max-w-[144px]" : undefined} />}
        />
      )}
      {k.profitFactor === null ? (
        <EmptyStat label="Profit factor" definition={KPI_DEFS.profitFactor} why={k.withR ? "no losing trade yet" : "no trades with R"} detail={k.withR ? `${r.full(k.grossWinR)} · no losses` : undefined} compact={premiumDashboard} />
      ) : (
        <StatWidget
          label="Profit factor"
          value={k.profitFactor}
          format="ratio"
          compact={premiumDashboard}
          visualLayout="beside"
          definition={KPI_DEFS.profitFactor}
          detail={[`${r.full(k.grossWinR)} / ${r.full(-k.grossLossR)}`, ofR].filter(Boolean).join(" · ")}
          visual={
            <ProfitBeam
              grossProfit={k.grossWinR}
              grossLoss={k.grossLossR}
              label={`Wins ${r.full(k.grossWinR)}, losses ${r.full(-k.grossLossR)}`}
              className={premiumDashboard ? "h-full w-full" : undefined}
            />
          }
        />
      )}
      {k.expectancyR === null ? (
        <EmptyStat label="Expectancy" definition={KPI_DEFS.expectancy} why="no trades with R" compact={premiumDashboard} />
      ) : (
        <StatWidget
          label="Expectancy"
          value={k.expectancyR}
          format={r.full}
          compact={premiumDashboard}
          result={resultBySign(k.expectancyR, 2)}
          definition={KPI_DEFS.expectancy}
          detail={ofR ?? `per trade · ${plural(k.withR, "trade")}`}
        />
      )}
      {ratio === null ? (
        <EmptyStat
          label="Avg win / avg loss"
          definition={KPI_DEFS.avg}
          why={k.avgWinR === null && k.avgLossR === null ? "no wins or losses yet" : k.avgWinR === null ? "no wins yet" : "no losses yet"}
          detail={k.avgWinR !== null ? `avg win ${formatR(k.avgWinR)}` : k.avgLossR !== null ? `avg loss ${formatR(k.avgLossR)}` : undefined}
          compact={premiumDashboard}
        />
      ) : (
        <StatWidget
          label="Avg win / avg loss"
          value={ratio}
          format="ratio"
          compact={premiumDashboard}
          visualLayout="below"
          definition={KPI_DEFS.avg}
          detail={ofR}
          visual={<TwoBar win={k.avgWinR!} loss={Math.abs(k.avgLossR!)} winLabel={r.full(k.avgWinR!)} lossLabel={r.full(k.avgLossR!)} className={premiumDashboard ? "max-w-36" : "max-w-24"} />}
        />
      )}
    </>
  );

  if (premiumDashboard) {
    return (
      <section aria-labelledby={headingId} className="@container">
        <h2 id={headingId} className="sr-only">
          Key figures
        </h2>
        <div data-kpi-grid="v4a" className={KPI_GRID_V4A}>
          {cards}
        </div>
      </section>
    );
  }

  return <div className={GRID}>{cards}</div>;
}
