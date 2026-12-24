"use client";

import { InsightMark } from "@/components/insights/insight-mark";
import { ArrowLeft, Target } from "lucide-react";
import Link from "@/components/ui/link";
import type { Route } from "next";
import { RuleBreakBadge } from "@/components/flags";
import { INSIGHTS } from "@chartemis/core";
import { isSmallSample, LowSamplePill, SampleSized } from "@/components/sample-size";
import { TagChip } from "@/components/tag-chip";
import { InfoTip } from "@/components/info-tip";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { shownSign } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RepEdgeScan, RepRecap, RepRecapInsight, RepRecapLine } from "@/lib/reports/recaps";
import { CopyPackButton, periodTrades, type PackSource } from "@/components/copy-pack-button";
import { recapPack } from "@/lib/review-pack/pack";
import { AmountText, Figure, pct, PlainText, ratio, SignedRText, signedR, useShownAmountMode } from "./stat-parts";

const INSIGHTS_LEVEL = Object.fromEntries(Object.values(INSIGHTS).map((m) => [m.key, m.level]));
const TONE_CLASS = { warning: "text-warn", positive: "text-laurel", info: "text-moonlight" } as const;
const TONE_WORD = { warning: "Watch", positive: "Good", info: "Note" } as const;

/** The period's insights, counted (5E). */
function InsightsSection({ insights }: { insights: readonly RepRecapInsight[] }) {
  return (
    <section aria-labelledby="recap-insights" className="card-surface flex flex-col gap-3 self-start p-5">
      <h2 id="recap-insights" className="type-card-title inline-flex items-center gap-2">
        <InsightMark size={18} className="text-moonlight" /> Insights
      </h2>
      {insights.length ? (
        <ul className="flex flex-col gap-1.5">
          {insights.map((i) => (
            <li key={i.key} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {i.href ? (
                  <Link href={i.href as Route} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {i.label}
                  </Link>
                ) : (
                  i.label
                )}{" "}
                <span className="type-label">· <span className={TONE_CLASS[i.tone]}>{TONE_WORD[i.tone]}</span></span>
              </span>
              <span className="tabular-nums text-muted-foreground">{i.count} {INSIGHTS_LEVEL[i.key] === "day" ? (i.count === 1 ? "day" : "days") : i.count === 1 ? "trade" : "trades"}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-label text-muted-foreground">No insights in this period.</p>
      )}
    </section>
  );
}

/**
 * A rule's cost this week, as on Models and rules: below zero it cost R (terracotta; greyed under ~10
 * decided trades); above zero it outperformed when missed, which is luck, not a gain (muted, said so).
 */
function EdgeCost({ costR, applied, missed }: { costR: number | null; applied: number; missed: number }) {
  if (costR === null) return <span className="type-label text-muted-foreground">— none kept</span>;
  const sign = shownSign(costR);
  if (sign < 0) return <span className={cn("tabular-nums", isSmallSample(applied) ? "text-muted-foreground" : "text-terracotta")}>{signedR(costR)}</span>;
  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <span className="tabular-nums text-muted-foreground">{signedR(costR)}</span>
      <span className="type-label whitespace-normal text-right text-muted-foreground">
        {sign > 0 ? "Outperformed when missed" : "Same as when kept"} <span className="whitespace-nowrap">(n = {missed})</span>
      </span>
    </span>
  );
}

/** Weekly edge scan: what missing each rule cost this week, from the grades' snapshots. */
export function EdgeScanSection({ scan, title = "Edge scan", id = "edge-scan", compact = false }: { scan: RepEdgeScan; title?: string; id?: string; /** The formula in an (i) tip (V1.1 P0-5), as on the weekly review. */ compact?: boolean }) {
  const how = `Rule cost = (average R when missed − average R when kept) × misses. Over ${scan.graded} graded ${scan.graded === 1 ? "trade" : "trades"}, discretionary left out.`;
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="type-card-title">
          {title}
        </h2>
        {compact ? <InfoTip label="How rule cost is worked out" text={how} /> : null}
        {compact && scan.rows.some((r) => isSmallSample(r.applied)) ? <LowSamplePill text="Rules decided on fewer than 10 trades have their cost greyed." /> : null}
      </div>
      {compact ? null : <p className="type-label text-muted-foreground">{how}</p>}
      {scan.rows.length ? (
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro text-muted-foreground">Rule</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Missed</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Rule cost</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {scan.rows.map((row) => (
              <TableRow key={row.id} className="h-10">
                <TableCell className="whitespace-normal">
                  {row.model ? <span className="text-muted-foreground">{row.model} · </span> : null}
                  {row.text}
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", isSmallSample(row.applied) && "text-muted-foreground")}>
                  {row.missed} of {row.applied}
                </TableCell>
                <TableCell className="text-right">
                  <EdgeCost costR={row.costR} applied={row.applied} missed={row.missed} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="type-label text-muted-foreground">{scan.graded ? "Every rule kept on the graded trades." : "No graded trades this week."}</p>
      )}
    </section>
  );
}

function GroupTable({ title, lines, id }: { title: string; lines: readonly RepRecapLine[]; id: string }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={id} className="type-card-title">
          {title}
        </h2>
      </div>
      <Table className="text-[13px]">
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">{title === "By model" ? "Model" : "Setup"}</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Win % · trades</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Average R</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {lines.map((g) => {
            const small = isSmallSample(g.trades);
            return (
              <TableRow key={g.name} className="h-10">
                <TableCell>{g.name}</TableCell>
                <TableCell className="text-right">
                  <SampleSized trades={g.trades} className="justify-end">
                    <PlainText>{pct(g.winRatePct)}</PlainText>
                  </SampleSized>
                </TableCell>
                <TableCell className="text-right">
                  <SignedRText value={g.avgR} muted={small} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}

/**
 * One recap (design-direction §2.8): computed from the trades, never written by AI. Sections:
 * headline figures; win rate and average R by model and by setup; rule breaks; recurring
 * mistakes; and "Fix this first", the costliest mistake (Ikram, 19 Nov 2026).
 */
export function RecapView({ recap: r, reviewHref = null, pack }: { recap: RepRecap; /** The period's trades for Copy for AI; no button without it. */ pack?: PackSource; /** A weekly recap's week to review (audit P1-2); null hides the button. */ reviewHref?: string | null }) {
  const chip = (value: string) => <TagChip category="mistakes" value={value} description={r.mistakeDescriptions[value]} />;
  const small = isSmallSample(r.stats.trades);
  // Money only where this page can show it: one known currency (Q93).
  const { mode, base, currency } = useShownAmountMode();
  const money = base !== null && currency !== "mixed" ? currency : null;
  const anyLowSample =
    small ||
    (r.fixFirst.kind === "cost" && isSmallSample(r.fixFirst.trades)) ||
    r.byModel.some((g) => isSmallSample(g.trades)) ||
    r.bySetup.some((g) => isSmallSample(g.trades));
  return (
    <div className="flex flex-col gap-6">
      <Link
        href={r.backHref as Route}
        className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> All recaps
      </Link>

      <section aria-labelledby="recap-title" className="card-surface flex flex-col gap-5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="recap-title" className="type-card-title">
              {r.kind === "weekly" ? "Weekly Recap" : "Monthly Recap"} · {r.label}
              {r.sample ? <span className="type-micro ml-2 rounded-sm bg-raised px-1.5 align-middle text-muted-foreground">Sample: month not finished</span> : null}
            </h2>
            <p className="type-label text-muted-foreground">
              Computed from your trades · {r.rangeLabel}
              {r.sample ? " (month not finished)" : ""} · {r.accountLabel}
            </p>
          </div>
          <div className="flex flex-wrap items-start gap-6">
            {pack ? <CopyPackButton variant="ghost" build={async () => recapPack(r, await periodTrades(pack, r.stats.trades, mode === "privacy"), { privacy: mode === "privacy", currency: money })} /> : null}
            {reviewHref ? (
              <Link href={reviewHref as Route} className={buttonVariants({ variant: "outline" })}>
                Review this week
              </Link>
            ) : null}
            <div className="flex flex-col items-end gap-1">
              <p className="type-label text-muted-foreground">Net</p>
              <AmountText amount={r.stats.net} className="type-kpi-hero" />
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-3 xl:grid-cols-6">
          <Figure label="Trades">
            <span className="tabular-nums">{r.stats.trades}</span>
          </Figure>
          <Figure label="Win %">
            <PlainText className={cn(small && "text-muted-foreground")}>{pct(r.stats.winRatePct)}</PlainText>
          </Figure>
          <Figure label="Profit factor (R)">
            <PlainText className={cn(small && "text-muted-foreground")}>{ratio(r.stats.profitFactor)}</PlainText>
          </Figure>
          <Figure label="Expectancy (R)" definition="Sum of net R ÷ closed trades with an R. Breakevens and all costs are included; a trade with no stop has no R and is left out.">
            <SignedRText value={r.stats.expectancyR} bySign muted={isSmallSample(r.stats.expectancyTrades)} />
            <span className="type-label ml-1 font-normal text-muted-foreground">of {r.stats.expectancyTrades}</span>
          </Figure>
          <Figure label="Discipline score" definition="Graded sections passed ÷ sections decided, over the period's graded trades that follow a model (discretionary trades apart).">
            <span className="tabular-nums">
              {r.discipline.score === null ? "—" : Math.round(r.discipline.score)}
              <span className="type-label ml-1 font-normal text-muted-foreground">of {r.discipline.graded} graded</span>
            </span>
          </Figure>
          <Figure label="Rule breaks">
            <span className="tabular-nums">{r.ruleBreaks.trades.length}</span>
          </Figure>
        </dl>
        {anyLowSample ? (
          <div className="flex flex-wrap items-center gap-2">
            <LowSamplePill text="Figures from fewer than 10 trades are greyed." />
            <span className="type-label text-muted-foreground">Figures from fewer than 10 trades are greyed.</span>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="fix-first" className="card-surface flex flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="fix-first" className="type-card-title inline-flex items-center gap-2">
            <Target aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" /> Fix this first
          </h2>
        </div>
        {r.fixFirst.kind === "cost" ? (
          <div className="flex flex-col gap-1.5">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {chip(r.fixFirst.value)}
              <SampleSized trades={r.fixFirst.trades}>
                <PlainText className={cn("font-semibold", isSmallSample(r.fixFirst.trades) ? "text-muted-foreground" : "text-terracotta")}>{signedR(r.fixFirst.costR)}</PlainText>
              </SampleSized>
            </p>
            <p className="type-label text-muted-foreground">
              Cost against the period&rsquo;s graded trades with no mistake and no rule break: n = {r.fixFirst.trades} mistake {r.fixFirst.trades === 1 ? "trade" : "trades"}, baseline n = {r.fixFirst.cleanTrades} clean{" "}
              {r.fixFirst.cleanTrades === 1 ? "trade" : "trades"} averaging {signedR(r.fixFirst.cleanAvgR)}.
            </p>
          </div>
        ) : r.fixFirst.kind === "no-baseline" ? (
          <p className="type-label text-muted-foreground">No clean graded trades (no mistake, no rule break) this period, so mistake cost can&rsquo;t be measured.</p>
        ) : r.fixFirst.outperformed.length ? (
          <div className="flex flex-col gap-2">
            <p className="type-label text-muted-foreground">No mistake cost R in this period.</p>
            <ul className="flex flex-col gap-1.5">
              {r.fixFirst.outperformed.map((m) => (
                <li key={m.value} className="flex flex-wrap items-center gap-2">
                  {chip(m.value)}
                  <span className="type-label text-muted-foreground">Outperformed clean trades (n = {m.trades}). Execution is graded separately from outcome.</span>
                </li>
              ))}
            </ul>
            <p className="type-label text-muted-foreground">
              Baseline n = {r.fixFirst.cleanTrades} clean {r.fixFirst.cleanTrades === 1 ? "trade" : "trades"}
              {r.fixFirst.cleanAvgR === null ? "" : ` averaging ${signedR(r.fixFirst.cleanAvgR)}`}.
            </p>
          </div>
        ) : (
          <p className="type-label text-muted-foreground">No mistake cost R in this period.</p>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <GroupTable id="by-model" title="By model" lines={r.byModel} />
        <GroupTable id="by-setup" title="By setup" lines={r.bySetup} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section aria-labelledby="rule-breaks" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="rule-breaks" className="type-card-title">
            Rule breaks
          </h2>
          {r.ruleBreaks.trades.length ? (
            <>
              <ul className="flex flex-col gap-1.5">
                {r.ruleBreaks.trades.map((t) => (
                  <li key={t.id} className="flex flex-col gap-1 text-sm">
                    <span className="flex items-center justify-between gap-3">
                      <Link href={t.href as Route} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                        {t.title}
                      </Link>
                      <SignedRText value={t.r} />
                    </span>
                    <span className="flex flex-col items-start gap-1">
                      <RuleBreakBadge />
                      <span className="type-label line-clamp-2 text-muted-foreground" title={t.reason}>
                        {t.reason}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              {r.ruleBreaks.trades.length > 1 && r.ruleBreaks.netR !== null ? (
                <p className="type-label text-muted-foreground">
                  Together <SignedRText value={r.ruleBreaks.netR} />
                </p>
              ) : null}
            </>
          ) : (
            <p className="type-label text-muted-foreground">No rule breaks.</p>
          )}
        </section>
        <section aria-labelledby="recurring" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="recurring" className="type-card-title">
            Recurring mistakes
          </h2>
          {r.recurringMistakes.length ? (
            <ul className="flex flex-wrap gap-2">
              {r.recurringMistakes.map((m) => (
                <li key={m.value} className="inline-flex items-center gap-1.5">
                  {chip(m.value)}
                  <span className="type-label text-muted-foreground">× {m.trades}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="type-label text-muted-foreground">No mistake appeared on more than one trade.</p>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {r.edgeScan ? <EdgeScanSection scan={r.edgeScan} /> : null}
        <InsightsSection insights={r.insights} />
      </div>
    </div>
  );
}
