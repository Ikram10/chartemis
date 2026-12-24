"use client";

import { instrumentWords, type Instrument } from "@chartemis/core";
import { AlertTriangle, ArrowUpRight, ChevronDown } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useId, useState } from "react";
import { DiscretionaryTag, ExecutionStarsDisplay, GradeMark } from "@/components/grade-mark";
import { TagChip } from "@/components/tag-chip";
import { formatPips } from "@/components/trade/price-format";
import { gradeDataFlag, gradedOn, RuleSections, summarizeGrade } from "@/components/trade/grade-summary";
import { buttonVariants } from "@/components/ui/button";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR } from "@/lib/format";
import type { TradeListRow } from "@/lib/trades/mapping";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
const capital = (w: string) => `${w[0]!.toUpperCase()}${w.slice(1)}`;

/**
 * Explicit grade-availability state (S3A / F1):
 * Never infer an ungraded trade from the absence of a grade object alone.
 */
export type TradeGradeState =
  | { readonly kind: "loaded"; readonly trade: LiveTrade; readonly gradeHref: string; readonly modelHref: string | null }
  | { readonly kind: "ungraded"; readonly accountActive: boolean; readonly gradeHref: string }
  | { readonly kind: "unavailable" }
  | { readonly kind: "missed" };

interface TradeResultDisplay {
  readonly headline: string;
  readonly headlineAria?: string;
  readonly headlineTone: string;
  readonly secondary: string | null;
  readonly secondaryAria?: string;
  readonly secondaryTone: string;
}

/**
 * Computes the trade result display per F3 (valid R, breakeven ±0.1R, missing R "No R",
 * missed trade "Not taken", sample trade) with Privacy masking on cash and size.
 */
function useTradeResultDisplay(trade: TradeListRow, currency: string): {
  readonly result: TradeResultDisplay;
  readonly sizeLabel: string;
  readonly sizeValue: string | null;
  readonly sizeAria: string | null;
  readonly stepsLabel: string;
  readonly stepsValue: string | null;
  readonly modelLabel: string;
  readonly privacy: boolean;
} {
  const mode = useViewMode((s) => s.mode);
  const privacy = mode === "privacy";
  const symbol = CURRENCY_SYMBOL[currency as keyof typeof CURRENCY_SYMBOL] ?? "";
  const hasR = trade.rStatus === "ok" && trade.r !== null;
  const tone = trade.result ? TONE[trade.result] : "";
  const moneyText = (v: number) => (privacy ? MASK : formatMoney(v, symbol));
  const moneyAria = (v: number) => (privacy ? "Monetary result hidden" : formatMoney(v, symbol));

  let result: TradeResultDisplay;
  if (trade.tradeType === "missed") {
    result = { headline: "Not taken", headlineTone: "text-muted-foreground", secondary: null, secondaryTone: "" };
  } else if (trade.tradeType === "sample") {
    result = {
      headline: trade.net !== null ? moneyText(trade.net) : "Sample trade",
      headlineAria: trade.net !== null ? `Sample trade, ${moneyAria(trade.net)}` : "Sample trade",
      headlineTone: "text-foreground",
      secondary: trade.net !== null ? "Sample trade" : null,
      secondaryTone: "text-muted-foreground",
    };
  } else if (!hasR) {
    // Executed trade without usable R: "No R" (never 0R), neutral monetary result (Q78).
    result = {
      headline: "No R",
      headlineTone: "text-muted-foreground",
      secondary: trade.net !== null ? moneyText(trade.net) : null,
      secondaryAria: trade.net !== null ? moneyAria(trade.net) : undefined,
      secondaryTone: "text-foreground",
    };
  } else if (mode === "currency" && trade.net !== null) {
    result = {
      headline: moneyText(trade.net),
      headlineAria: moneyAria(trade.net),
      headlineTone: tone,
      secondary: formatR(trade.r!),
      secondaryTone: tone,
    };
  } else {
    result = {
      headline: formatR(trade.r!),
      headlineTone: tone,
      secondary: trade.net !== null ? moneyText(trade.net) : null,
      secondaryAria: trade.net !== null ? moneyAria(trade.net) : undefined,
      secondaryTone: tone,
    };
  }

  const w = instrumentWords({
    unit: (trade.sizeUnit ?? undefined) as Instrument["unit"],
    stepName: (trade.stepName ?? undefined) as Instrument["stepName"],
  });
  const sizeValue = trade.lots !== null ? (privacy ? MASK : w.sizeNumber(trade.lots)) : null;
  const sizeAria = trade.lots !== null ? (privacy ? `${capital(w.units)} hidden` : `${w.sizeNumber(trade.lots)} ${w.units}`) : null;
  const stepsValue = trade.pips !== null ? formatPips(trade.pips) : null;
  const modelLabel = trade.discretionary
    ? trade.modelName
      ? `${trade.modelName} · Discretionary`
      : "Discretionary"
    : (trade.modelName ?? "No model");

  return {
    result,
    sizeLabel: capital(w.units),
    sizeValue,
    sizeAria,
    stepsLabel: `Gross ${w.steps}`,
    stepsValue,
    modelLabel,
    privacy,
  };
}

/**
 * S3A Unified Expandable Trade Summary:
 * Replaces the tall statistics strip and separate GradeSummaryBar with one coherent ~80px
 * expandable card-well. Independently actionable disclosure button and sibling links.
 */
export function TradeSummary({
  trade,
  currency,
  tradeHref,
  gradeState,
  initialExpanded = false,
}: {
  readonly trade: TradeListRow;
  readonly currency: string;
  readonly tradeHref: string;
  readonly gradeState: TradeGradeState;
  readonly initialExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(initialExpanded);
  const panelId = useId();
  const { result, sizeLabel, sizeValue, sizeAria, stepsLabel, stepsValue, modelLabel } = useTradeResultDisplay(trade, currency);

  const loadedTrade = gradeState.kind === "loaded" ? gradeState.trade : null;
  const grade = loadedTrade?.grade ?? null;
  const gradeView = grade?.view ?? null;
  const gradeMeta = loadedTrade && gradeView ? summarizeGrade(gradeView, gradeDataFlag(loadedTrade)) : null;
  const executionStars = grade?.executionStars ?? trade.rating?.executionStars ?? null;

  const isConfirmedUngraded =
    gradeState.kind === "ungraded" || (gradeState.kind === "loaded" && !grade && trade.tradeType === "live");
  const ungradedAccountActive =
    gradeState.kind === "ungraded" ? gradeState.accountActive : (loadedTrade?.accountActive ?? false);
  const ungradedHref = gradeState.kind === "ungraded" || gradeState.kind === "loaded" ? gradeState.gradeHref : null;

  const sideLabel = trade.direction === "long" ? "Long" : "Short";
  const hasSecondaryUnits = sizeValue !== null || stepsValue !== null;

  return (
    <section
      aria-label="Trade summary"
      data-slot="premium-trade-summary"
      className="rounded-[12px] border border-hairline bg-raised px-4 py-3"
    >
      <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-5 gap-y-3">
        {/* Left: direction, model, and financial result */}
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="type-label text-muted-foreground">
            <span>{sideLabel}</span>
            <span aria-hidden className="mx-1.5">
              ·
            </span>
            <span className="break-words">{modelLabel}</span>
            {trade.tradeType === "missed" ? (
              <>
                <span aria-hidden className="mx-1.5">
                  ·
                </span>
                <span>Missed trade</span>
              </>
            ) : null}
          </p>
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span
              className={cn("type-figure tabular-nums", result.headlineTone)}
              aria-label={result.headlineAria}
              title={result.headlineAria}
            >
              {result.headline}
            </span>
            {result.secondary ? (
              <span
                className={cn("type-body font-medium tabular-nums", result.secondaryTone)}
                aria-label={result.secondaryAria}
                title={result.secondaryAria}
              >
                {result.secondary}
              </span>
            ) : null}
          </div>
        </div>

        {/* Middle: discipline (Rules kept) & optional moonlight execution stars */}
        {trade.tradeType !== "missed" && trade.tradeType !== "sample" ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-slot="trade-summary-grade">
            {gradeState.kind === "unavailable" ? (
              <span className="type-label text-muted-foreground">Grade unavailable</span>
            ) : isConfirmedUngraded ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="type-label text-muted-foreground">Not graded</span>
                {ungradedAccountActive && ungradedHref ? (
                  <Link
                    href={ungradedHref as Route}
                    className="type-label inline-flex min-h-8 items-center rounded-sm px-1 font-medium text-foreground underline underline-offset-4 outline-none hover:text-foreground/80 focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
                  >
                    Grade
                  </Link>
                ) : !ungradedAccountActive ? (
                  <span className="type-label text-muted-foreground">· Account archived</span>
                ) : null}
              </div>
            ) : grade && gradeMeta && gradeView ? (
              <>
                <div className="flex flex-wrap items-center gap-1.5">
                  {gradeMeta.verdict === "discretionary" ? (
                    <DiscretionaryTag />
                  ) : (
                    <>
                      <span
                        className={cn(
                          "type-body font-semibold tabular-nums",
                          gradeMeta.verdict === "rule-break" ? "text-crimson" : "text-foreground",
                        )}
                      >
                        {gradeMeta.shortScore}
                      </span>
                      {gradeMeta.open ? null : (
                        <GradeMark
                          letter={gradeMeta.letter}
                          discretionary={false}
                          detail={gradeView.automaticFail ? "hard rule missed" : undefined}
                          size="sm"
                        />
                      )}
                      {gradeMeta.verdict === "rule-break" ? (
                        <span className="type-label font-medium text-crimson">Rule break</span>
                      ) : null}
                    </>
                  )}
                </div>
                {typeof executionStars === "number" ? (
                  <ExecutionStarsDisplay stars={executionStars} size="sm" />
                ) : null}
              </>
            ) : grade && grade.verdict === "discretionary" ? (
              <>
                <DiscretionaryTag />
                {typeof executionStars === "number" ? (
                  <ExecutionStarsDisplay stars={executionStars} size="sm" />
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        {/* Right: independently actionable sibling controls (never nested) */}
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded((o) => !o)}
            className={cn(
              buttonVariants({ variant: "ghost", size: "sm" }),
              "min-h-9 gap-1 px-2.5 text-muted-foreground hover:text-foreground max-sm:min-h-11 pointer-coarse:min-h-11",
            )}
          >
            <span>{expanded ? "Hide details" : "Details"}</span>
            <ChevronDown
              aria-hidden
              strokeWidth={1.5}
              className={cn("size-4 transition-transform duration-(--duration-ui)", expanded && "rotate-180")}
            />
          </button>
          <Link
            href={tradeHref as Route}
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "min-h-9 bg-surface max-sm:min-h-11 pointer-coarse:min-h-11",
            )}
          >
            View trade details <ArrowUpRight aria-hidden strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {/* Expanded details panel */}
      {expanded ? (
        <div
          id={panelId}
          data-slot="trade-summary-details"
          className="mt-3 flex flex-col gap-3 border-t border-hairline pt-3"
        >
          {hasSecondaryUnits ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-8">
              {sizeValue !== null ? (
                <div className="flex flex-col gap-0.5">
                  <dt className="type-label text-muted-foreground">{sizeLabel}</dt>
                  <dd
                    className="type-body font-mono font-medium tabular-nums text-foreground"
                    aria-label={sizeAria ?? undefined}
                    title={sizeAria ?? undefined}
                  >
                    {sizeValue}
                  </dd>
                </div>
              ) : null}
              {stepsValue !== null ? (
                <div className="flex flex-col gap-0.5">
                  <dt className="type-label text-muted-foreground">{stepsLabel}</dt>
                  <dd className="type-body font-mono font-medium tabular-nums text-foreground">{stepsValue}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {gradeState.kind === "unavailable" ? (
            <p className="type-body text-muted-foreground">
              Saved grade details couldn&apos;t be loaded. Your trade note remains editable below.
            </p>
          ) : null}

          {grade?.changedSince ? (
            <p role="status" className="type-label chip-warn flex items-center gap-2 rounded-md px-3 py-2">
              <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
              This trade changed after it was graded (a corrected stop, new closes or an edit). The grade keeps the R it was graded on until you grade again.
            </p>
          ) : null}

          {grade && loadedTrade ? (
            <>
              {gradeView ? (
                <RuleSections view={gradeView} />
              ) : (
                <p className="type-body text-muted-foreground">Discretionary, with no model: no rules to grade against.</p>
              )}

              {grade.tags.length || grade.emotion ? (
                <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-2.5">
                  {grade.tags.map((t) => (
                    <TagChip
                      key={t.id}
                      category={t.category}
                      value={t.value}
                      model={gradeView?.modelName}
                      description={t.description ?? undefined}
                    />
                  ))}
                  {grade.emotion ? <span className="type-label text-muted-foreground">Emotion: {grade.emotion}</span> : null}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-4 border-t border-hairline pt-2">
                {loadedTrade.accountActive && gradeState.kind === "loaded" ? (
                  <Link
                    href={gradeState.gradeHref as Route}
                    className="type-label inline-flex min-h-8 items-center rounded-sm font-medium text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
                  >
                    Grade again
                  </Link>
                ) : (
                  <span className="type-label text-muted-foreground">Account archived · restore it to grade</span>
                )}
                {gradeState.kind === "loaded" && gradeState.modelHref ? (
                  <Link
                    href={gradeState.modelHref as Route}
                    className="type-label inline-flex min-h-8 items-center rounded-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
                  >
                    View model
                  </Link>
                ) : null}
                <span className="type-label ml-auto text-muted-foreground">
                  Graded {gradedOn(grade.gradedAt, loadedTrade.timeZone)}
                </span>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
