"use client";

import { isSmallSample, SampleSized } from "@/components/sample-size";
import { AmountText, pct, PlainText } from "@/components/reports/stat-parts";
import { STARTING_BALANCE } from "./fixtures";
import { ModelIcon } from "@/components/models/model-icon";
import { cn } from "@/lib/utils";
import { modelHeadline, modelHeadlineTies, STRATEGIES } from "./models-data";

const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
const HEADLINES = [
  { key: "best", label: "Best performing model" },
  { key: "least", label: "Least performing model" },
  { key: "mostActive", label: "Most active model" },
  { key: "bestWinRate", label: "Best win rate" },
] as const;

/** The lab's four headline cards over the three template models (fixture month), each with its trade count; ties are named. */
export function Headlines() {
  const rows = modelHeadline();
  const ties = modelHeadlineTies();
  if (!rows || !ties) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
      {HEADLINES.map(({ key, label }, i) => {
        const row = rows[i]!;
        const tie = ties[key] > 1 ? `${ties[key]} models tied` : null;
        const name = STRATEGIES.find((s) => s.id === row.slug)!.name;
        return (
          <section key={key} aria-label={label} className={cn("card-surface flex flex-col gap-2 p-5", i === 0 && "md:col-span-2")}>
            <p className="type-label text-muted-foreground">{label}</p>
            <p className="flex items-center gap-2 text-base font-semibold">
              <ModelIcon slug={row.slug} />
              {name}
              {tie ? <span className="type-label font-normal text-muted-foreground">· {tie}</span> : null}
            </p>
            <SampleSized trades={row.trades} className="flex-wrap gap-y-1" pill>
              {key === "bestWinRate" ? (
                <PlainText className={cn("type-kpi", isSmallSample(row.trades) && "text-muted-foreground")}>{pct(row.winRatePct)}</PlainText>
              ) : key === "mostActive" ? (
                <span className="type-kpi tabular-nums">
                  {row.trades}
                  <span className="sr-only"> {plural(row.trades)}</span>
                </span>
              ) : (
                <AmountText amount={row.net} startBalance={STARTING_BALANCE} muted={isSmallSample(row.trades)} className={i === 0 ? "type-kpi-hero" : "type-kpi"} />
              )}
            </SampleSized>
          </section>
        );
      })}
    </div>
  );
}
