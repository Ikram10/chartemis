"use client";

import { useMemo } from "react";
import { usePageCurrency } from "@/components/currency-context";
import { ProfitBeam, TwoBar, WinSplit } from "@/components/charts/kpi-visuals";
import { resultOf } from "@/components/result-badge";
import { StatWidget } from "@/components/stat-widget";
import { KPI_DEFS, KPI_GRID } from "@/components/dashboard/live-kpis";
import { averagesIn, grossIn, netIn } from "@/lab/dashboard-data";
import { avgWinLossRatio, FIXTURE_SUMMARY } from "@/lab/fixtures";
import { unitFor, useViewMode, type ViewMode } from "@/lib/view-mode";

const NET_LABEL: Record<ViewMode, string> = {
  r: "Net R",
  currency: "Net P&L",
  percent: "Net return",
  pips: "Gross pips",
  privacy: "Net R",
};

/**
 * The Dashboard's first row (design-direction §2.2): Net, Trade win %, Profit factor, Day win %
 * and Avg win / avg loss. Amounts follow the view mode; the two ratios are always in R, because
 * Chartemis grades in R (design-direction §4).
 */
export function KpiRow() {
  const currency = usePageCurrency();
  const moneyOff = currency === "mixed" || currency === null;
  const raw = useViewMode((s) => s.mode);
  const mode: ViewMode = (raw === "currency" || raw === "percent") && moneyOff ? "r" : raw;
  const unit = useMemo(() => unitFor(mode, { currency }), [mode, currency]);
  // Ratios stay in R in every mode, so their ring and bar are sized in R too.
  const ratioUnit = useMemo(() => unitFor("r"), []);
  const usdUnit = useMemo(() => unitFor("currency", { currency }), [currency]);
  const pctUnit = useMemo(() => unitFor("percent"), []);
  const grossR = grossIn("r");
  const avgR = averagesIn("r");
  const avg = averagesIn(mode);
  const expectancyR = netIn("r") / FIXTURE_SUMMARY.trades;
  const netSecondary =
    mode === "privacy" || moneyOff
      ? undefined
      : mode === "r"
        ? `${usdUnit.full(netIn("currency"))} · ${pctUnit.full(netIn("percent"))}`
        : mode === "currency"
          ? `${ratioUnit.full(netIn("r"))} · ${pctUnit.full(netIn("percent"))}`
          : mode === "percent"
            ? `${ratioUnit.full(netIn("r"))} · ${usdUnit.full(netIn("currency"))}`
            : ratioUnit.full(netIn("r"));

  return (
    <div className={KPI_GRID}>
      <StatWidget
        label={NET_LABEL[mode]}
        value={netIn(mode)}
        format={unit.full}
        hero
        result={resultOf(netIn("r"))}
        definition={
          mode === "pips"
            ? "Sum of the price move of every live trade, in pips, before costs. Not net: R and $ include commission and swap."
            : "Sum of every live trade's result, after commission and swap."
        }
        secondary={netSecondary}
        detail={`${FIXTURE_SUMMARY.trades} trades`}
      />
      <StatWidget
        label="Trade win %"
        value={FIXTURE_SUMMARY.winRatePct}
        format="percent"
        definition="Wins ÷ live trades. A trade inside the account's breakeven band (±0.1R by default) is not a win."
        visual={<WinSplit wins={FIXTURE_SUMMARY.wins} breakevens={FIXTURE_SUMMARY.breakevens} losses={FIXTURE_SUMMARY.losses} />}
      />
      <StatWidget
        label="Profit factor"
        value={FIXTURE_SUMMARY.profitFactor}
        format="ratio"
        definition="Gross profit ÷ gross loss, in R after costs, from unrounded R. Breakeven trades are left out."
        detail={`${ratioUnit.full(grossR.profit)} / ${ratioUnit.full(-grossR.loss)}`}
        visual={
          <ProfitBeam
            grossProfit={grossR.profit}
            grossLoss={grossR.loss}
            label={`Gross profit ${ratioUnit.full(grossR.profit)}, gross loss ${ratioUnit.full(-grossR.loss)}`}
          />
        }
      />
      <StatWidget
        label="Expectancy"
        value={expectancyR}
        format={ratioUnit.full}
        result={Math.round(expectancyR * 100) === 0 ? undefined : expectancyR > 0 ? "win" : "loss"}
        definition={KPI_DEFS.expectancy}
        detail={`per trade · ${FIXTURE_SUMMARY.trades} trades`}
      />
      <StatWidget
        label="Avg win / avg loss"
        value={avgWinLossRatio()}
        format="ratio"
        definition="Average winning trade ÷ average losing trade, in R after costs."
        visual={<TwoBar win={avgR.win} loss={avgR.loss} winLabel={unit.full(avg.win)} lossLabel={unit.full(-avg.loss)} className="max-w-24" />}
      />
    </div>
  );
}
