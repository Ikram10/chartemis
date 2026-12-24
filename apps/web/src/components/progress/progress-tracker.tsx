"use client";

import { Pencil } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { ScoreBar } from "@/components/charts/score-radar";
import { EmptyCell, HeatMap } from "@/components/heat-map";
import { InfoTip } from "@/components/info-tip";
import { DISCIPLINE_STREAK_TIP, DisciplineMark } from "@/components/progress/discipline-streak";
import { isSmallSample } from "@/components/sample-size";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { scoreTrend, STAGES, type ProgressView } from "@/lib/progress/view";
import { ScoreSparkline } from "@/components/charts/score-sparkline";
import { useLabPremiumPreview } from "@/components/shell/use-premium-design";
import { Average, Card, CheckValue, days, journalCounts, Outcome, pct, todayNote } from "./progress-parts";
import { PremiumProgress } from "./progress-premium";

/** Progress Tracker (design-direction §2.10, `df9ef6e9`): streak, period score, today, heat map, current rules. */
export function ProgressTracker({ view }: { view: ProgressView }) {
  // S6: a lab-only preview (`?design=premium` on /lab/progress); signed-in Progress never shows it.
  const premium = useLabPremiumPreview();
  return premium ? <PremiumProgress view={view} /> : <CurrentProgress view={view} />;
}

function CurrentProgress({ view }: { view: ProgressView }) {
  const { summary, today: t, summaries: rules } = view;
  const counts = journalCounts(view.days);
  const trend = scoreTrend(view.days, t);
  return (
    <div className="flex flex-col gap-6">
      {/* V1.1 P1-2: one KPI strip, then today's rules beside the heat map, then the rules table. */}
      {/* UI upgrade PR 4 (Ikram, 10 Dec 2026): the streak and today's score in one card, with your
          30-day norm beside today, then the period score. */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Card id="progress-streak" title="Discipline" className="md:col-span-2">
            <dl className="flex flex-wrap items-end gap-x-12 gap-y-4">
              <div className="flex flex-col gap-1">
                <dt className="type-label flex items-center gap-1.5 text-muted-foreground">
                  Streak
                  <InfoTip label="About the discipline streak" text={DISCIPLINE_STREAK_TIP} />
                </dt>
                {/* The page's one hero: one streak (audit P2-1, Ikram 9 Dec 2026). */}
                <dd className="flex flex-wrap items-baseline gap-2">
                  <span className="type-kpi-hero tabular-nums">{summary.streak.current}</span>
                  <span className="type-body text-muted-foreground">{summary.streak.current === 1 ? "day" : "days"}</span>
                  <DisciplineMark mark={summary.streak.mark} />
                </dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="type-label text-muted-foreground">Today</dt>
                <dd className="type-kpi tabular-nums">
                  <span aria-hidden>
                    {t.score.met}/{t.score.decided}
                  </span>
                  <span className="sr-only">{`${t.score.met} of ${t.score.decided} daily checks met`}</span>
                </dd>
                <dd className="type-label max-w-56 text-muted-foreground tabular-nums">{todayNote(t.score.met, t.score.decided, t.score.open, t.checks.length)}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="type-label text-muted-foreground">30-day average</dt>
                <dd className="flex items-end gap-3">
                  <span className="type-figure tabular-nums">{trend.average === null ? "—" : pct(trend.average)}</span>
                  <ScoreSparkline points={trend.points} className="mb-1" />
                </dd>
                <dd className="type-label text-muted-foreground tabular-nums">{trend.average === null ? "No scored days yet" : `Day score over ${days(trend.points.length)}`}</dd>
              </div>
            </dl>
            <dl className="type-label flex flex-wrap gap-x-8 gap-y-2 border-t border-border pt-3 text-muted-foreground">
              <div className="flex items-baseline gap-1.5">
                <dt>Best streak</dt>
                <dd className="font-semibold text-foreground tabular-nums">{days(summary.streak.best)}</dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="flex items-center gap-1.5">
                  Daily checks met
                  <InfoTip label="About daily checks met" text="Days with all daily checks met. A late plan still counts if saved by the first entry. Days with open checks or no score are excluded." />
                </dt>
                <dd className="font-semibold text-foreground tabular-nums">{`${summary.perfectDays} of ${days(summary.scoredDays)}`}</dd>
              </div>
            </dl>
          </Card>
          <Card id="progress-period" title={`Period score · ${view.periodLabel}`} className="self-start">
            <p className="type-kpi">{pct(summary.periodScore)}</p>
            <ScoreBar value={summary.periodScore === null ? null : Math.round(summary.periodScore * 100)} label="Period score" ticks={false} />
            <p className="type-label text-muted-foreground tabular-nums">{`${summary.met} of ${summary.decided} daily checks met`}</p>
          </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card id="progress-checklist" title={`Today · ${t.label}`}>
          <div className="flex flex-col gap-4">
            {STAGES.map((stage) => {
              const inStage = view.rules.filter((r) => r.stage === stage.id && r.enabled);
              return (
                <div key={stage.id} className="flex flex-col gap-1">
                  <h3 className="type-card-title">{stage.label}</h3>
                  {inStage.length ? (
                    <ul className="flex flex-col">
                      {inStage.map((rule) => {
                        const check = t.checks.find((c) => c.rule === rule.id);
                        if (!check) return null;
                        const href =
                          check.outcome === "open"
                            ? rule.id === "journal-by"
                              ? "/today"
                              : rule.id === "day-closed"
                                ? "/today/close"
                                : null
                            : null;
                        return (
                          <li key={rule.id} className="flex min-h-10 items-center justify-between gap-3 border-t border-border py-2">
                            <span className="flex flex-col">
                              {href ? (
                                <Link href={href as Route} className="type-body rounded-sm underline underline-offset-4 outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
                                  {rule.title}
                                </Link>
                              ) : (
                                <span className="type-body">{rule.title}</span>
                              )}
                              <CheckValue check={check} />
                            </span>
                            <Outcome outcome={check.outcome} late={check.late} due={check.due} />
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="type-body border-t border-border py-2 text-muted-foreground">No {stage.label} rules.</p>
                  )}
                </div>
              );
            })}
          </div>
        </Card>

        <Card id="progress-heatmap" title="Progress tracker" className="self-start" aside={<span className="type-label text-muted-foreground">Day score: daily checks met ÷ checks decided</span>}>
          {/* Opens on the latest weeks when it has to scroll (a phone, V1.1 P0-8). */}
          <div
            className="overflow-x-auto"
            ref={(el) => {
              if (el) el.scrollLeft = el.scrollWidth;
            }}
          >
            <HeatMap cells={view.heatMap} weekdaysOnly size="lg" />
          </div>
          <p className="type-label flex items-center gap-1.5 text-muted-foreground">
            <EmptyCell className="size-3" />
            Nothing to score (before the account start, or no trade and no recorded plan)
          </p>
        </Card>
      </div>

      <section aria-labelledby="progress-rules" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="progress-rules" className="type-card-title">
            Current rules
          </h2>
          <Link href={view.editHref as Route} className={buttonVariants({ variant: "ghost", size: "sm" })}>
            <Pencil aria-hidden strokeWidth={1.5} />
            Edit rules
          </Link>
        </div>
        <Table>
          <caption className="sr-only">Current rules with follow rate</caption>
          <TableHeader>
            <TableRow>
              <TableHead>Rule</TableHead>
              <TableHead>Group</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead>Today</TableHead>
              <TableHead>Average</TableHead>
              <TableHead className="text-right">Rule streak</TableHead>
              <TableHead className="text-right">Follow rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.map((r) => {
              const small = isSmallSample(r.decided);
              return (
                <TableRow key={r.rule.id}>
                  <TableCell className="font-medium">{r.rule.title}</TableCell>
                  <TableCell>{STAGES.find((s) => s.id === r.rule.stage)!.label}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-1.5">
                      {r.rule.condition}
                      <InfoTip
                        label={`About ${r.rule.title}`}
                        text={`Source: ${r.rule.src}${r.rule.id === "journal-by" ? ` · On time ${counts.onTime} · late ${counts.late}` : ""}`}
                      />
                    </span>
                  </TableCell>
                  <TableCell>
                    {r.today ? <Outcome outcome={r.today.outcome} late={r.today.late} due={r.today.due} /> : <span className="type-label text-muted-foreground">Off</span>}
                  </TableCell>
                  <TableCell>
                    <Average average={r.average} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{days(r.streak)}</TableCell>
                  <TableCell className={cn("text-right tabular-nums", small && "text-muted-foreground")}>
                    {pct(r.rate)} <span className="type-label text-muted-foreground">{`${r.met} of ${days(r.decided)}`}</span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="type-label text-muted-foreground">
          Follow rate = days met ÷ days decided. {view.footnote ? `${view.footnote} ` : ""}
          <InfoTip label="About greyed figures" text="Under 10 decided days, a rule's figures are greyed." />
        </p>
      </section>
    </div>
  );
}
