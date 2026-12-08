"use client";

import { useMemo } from "react";
import { ProfitBeam, TwoBar, WinSplit } from "@/components/charts/kpi-visuals";
import { resultOf } from "@/components/result-badge";
import { StatWidget } from "@/components/stat-widget";
import { averagesIn, grossIn, netIn } from "@/lab/dashboard-data";
import { avgWinLossRatio, FIXTURE_SUMMARY } from "@/lab/fixtures";
import { dayResults } from "@/lab/system-data";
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
  const mode = useViewMode((s) => s.mode);
  const unit = useMemo(() => unitFor(mode), [mode]);
  const days = dayResults();
  // Ratios stay in R in every mode, so their ring and bar are sized in R too.
  const ratioUnit = useMemo(() => unitFor("r"), []);
  const grossR = grossIn("r");
  const avgR = averagesIn("r");
  const avg = averagesIn(mode);
  const dayCount = days.wins + days.breakevens + days.losses;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 sm:gap-6 xl:grid-cols-6 xl:[&>*]:col-span-2 xl:[&>*:nth-child(-n+2)]:col-span-3 min-[1440px]:grid-cols-5 min-[1440px]:[&>*]:col-span-1 min-[1440px]:[&>*:nth-child(-n+2)]:col-span-1 2xl:grid-cols-[1.25fr_repeat(4,minmax(0,1fr))] max-sm:[&>*:first-child]:col-span-2">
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
        label="Day win %"
        value={Math.round((days.wins / dayCount) * 100)}
        format="percent"
        definition="Winning days ÷ days with a trade."
        detail={`${dayCount} days`}
        visual={<WinSplit wins={days.wins} breakevens={days.breakevens} losses={days.losses} unit="days" />}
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
