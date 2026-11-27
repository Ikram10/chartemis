"use client";

import { InfoTip } from "@/components/info-tip";
import { formatR, formatRatio } from "@/lib/format";
import { CURRENCY_SYMBOL, type Currency } from "@/lib/accounts/model";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

/** The Dashboard's first row on real trades, already worked out on the server (core stats, nullable R). */
export interface KpiFigures {
  readonly trades: number;
  /** Trades with an R: the base of every R and result figure. */
  readonly withR: number;
  readonly netR: number | null;
  /** Null when the accounts use different currencies (Q93): money is never added across them. */
  readonly netMoney: number | null;
  readonly currency: Currency | null;
  readonly winRatePct: number | null;
  readonly wins: number;
  readonly breakevens: number;
  readonly losses: number;
  readonly profitFactor: number | null;
  readonly dayWinPct: number | null;
  readonly days: number;
  /** The breakeven band a day's summed net R was judged against. */
  readonly dayBreakevenR: number;
  readonly avgWinR: number | null;
  readonly avgLossR: number | null;
}

/** Coloured by the sign as displayed (Q76): +0.004R shows "+0.00R" and has no colour. */
const tone = (v: number | null, digits = 2) => {
  if (v === null) return "text-muted-foreground";
  const shown = Number(v.toFixed(digits));
  return shown > 0 ? "text-laurel" : shown < 0 ? "text-terracotta" : "";
};

function Dash({ why }: { why: string }) {
  return (
    <span className="tabular-nums text-muted-foreground">
      —<span className="sr-only"> {why}</span>
    </span>
  );
}

function Kpi({ label, info, children, note }: { label: string; info: string; children: React.ReactNode; note?: string }) {
  return (
    <section aria-label={label} className="card-surface flex flex-col gap-2 p-5">
      <p className="type-label inline-flex items-center gap-1 text-muted-foreground">
        {label} <InfoTip label={`About ${label}`} text={info} />
      </p>
      <p className="type-kpi">{children}</p>
      {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
    </section>
  );
}

/**
 * The five KPI cards on real trades (design-direction §2.2, Phase 4B-iii-a). R is the default view;
 * money shows in the money view only when the accounts share a currency (Q93), masked in privacy. A
 * figure with no trades behind it is "—", never 0.
 */
export function LiveKpis({ k }: { k: KpiFigures }) {
  const mode = useViewMode((s) => s.mode);
  // A figure that leaves trades with no R out says how many it used (feature-parity, nullable R).
  const ofR = k.withR < k.trades ? `of ${k.withR} with R` : undefined;
  const money = mode === "currency" && k.netMoney !== null && k.currency;
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <Kpi label="Net result" info="Net of commission, fees and swap. R adds up trades with an R; a trade with no stop counts in money only." note={`${k.trades} ${k.trades === 1 ? "trade" : "trades"}${k.withR < k.trades ? ` · ${k.withR} with R` : ""}`}>
        {money ? (
          <span className={cn("tabular-nums", tone(k.netMoney))}>{formatMoney(k.netMoney!, CURRENCY_SYMBOL[k.currency!])}</span>
        ) : mode === "privacy" && k.netR === null ? (
          MASK
        ) : k.netR === null ? (
          <Dash why="no trades with R" />
        ) : (
          <span className={cn("tabular-nums", tone(k.netR))}>{formatR(k.netR)}</span>
        )}
      </Kpi>
      <Kpi label="Trade win %" info="Wins over trades with a result, breakevens counted (±your breakeven threshold)." note={k.winRatePct === null ? undefined : [`${k.wins} W · ${k.breakevens} BE · ${k.losses} L`, ofR].filter(Boolean).join(" · ")}>
        {k.winRatePct === null ? <Dash why="no trades with R" /> : <span className="tabular-nums">{Math.round(k.winRatePct)}%</span>}
      </Kpi>
      <Kpi label="Profit factor" info="Net R of the wins ÷ net R of the losses; breakevens left out." note={k.profitFactor === null ? undefined : ofR}>
        {k.profitFactor === null ? <Dash why={k.withR ? "no losing trade yet" : "no trades with R"} /> : <span className="tabular-nums">{formatRatio(k.profitFactor)}</span>}
      </Kpi>
      <Kpi label="Day win %" info={`Winning days over days with a result; a day's result is its summed net R (breakeven within ±${k.dayBreakevenR}R). Trades with no R are left out.`} note={k.days ? `of ${k.days} ${k.days === 1 ? "day" : "days"} with R` : undefined}>
        {k.dayWinPct === null ? <Dash why="no days with R" /> : <span className="tabular-nums">{Math.round(k.dayWinPct)}%</span>}
      </Kpi>
      <Kpi label="Avg win / avg loss" info="Average winning trade and average losing trade, in R." note={k.avgWinR === null && k.avgLossR === null ? undefined : ofR}>
        {k.avgWinR === null && k.avgLossR === null ? (
          <Dash why="no wins or losses yet" />
        ) : (
          <span className="tabular-nums">
            <span className="text-laurel">{k.avgWinR === null ? "—" : formatR(k.avgWinR)}</span> <span className="text-muted-foreground">/</span>{" "}
            <span className="text-terracotta">{k.avgLossR === null ? "—" : formatR(k.avgLossR)}</span>
          </span>
        )}
      </Kpi>
    </div>
  );
}
