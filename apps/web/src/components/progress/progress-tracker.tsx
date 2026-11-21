"use client";

import type { RuleOutcome } from "@chartemis/core";
import { CircleCheck, CircleDashed, CircleMinus, CircleX, Clock, Pencil } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ScoreBar } from "@/components/charts/score-radar";
import { HeatMap } from "@/components/heat-map";
import { isSmallSample } from "@/components/sample-size";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { PROGRESS_RULES, progressScoreHeatMap, progressSummary, ruleSummaries, STAGES, today } from "@/lab/progress-data";

/** Each outcome has an icon and a word; colour is never the only cue. A missed habit is a warning (ochre); crimson stays for rule breaks, laurel and terracotta for trade results. */
const OUTCOME: Record<RuleOutcome, { label: string; icon: typeof CircleCheck; tone: string }> = {
  met: { label: "Met", icon: CircleCheck, tone: "text-foreground" },
  missed: { label: "Missed", icon: CircleX, tone: "text-ochre" },
  open: { label: "Open", icon: Clock, tone: "text-moonlight" },
  "not-applicable": { label: "No trades", icon: CircleMinus, tone: "text-muted-foreground" },
  "not-recorded": { label: "Not recorded", icon: CircleDashed, tone: "text-muted-foreground" },
};

function Outcome({ outcome }: { outcome: RuleOutcome }) {
  const o = OUTCOME[outcome];
  const Icon = o.icon;
  return (
    <span className={cn("type-label inline-flex items-center gap-1.5 whitespace-nowrap", o.tone)}>
      <Icon aria-hidden strokeWidth={1.5} className="size-4" />
      {o.label}
    </span>
  );
}

function Card({ id, title, children, className, aside }: { id: string; title: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn("card-surface flex flex-col gap-3 p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="type-label text-muted-foreground">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;

/** Progress Tracker (design-direction §2.10, `df9ef6e9`): streak, period score, today, heat map, current rules. */
export function ProgressTracker() {
  const summary = progressSummary();
  const t = today();
  const rules = ruleSummaries();
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[16rem_minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="flex flex-col gap-6">
          <Card id="progress-streak" title="Current streak">
            {/* The streak numeral is a mythos moment (design-direction §6): Cinzel. Laurels only at 20 / 50 / 100. */}
            <p className="flex items-baseline gap-2">
              <span className="type-streak tabular-nums">{summary.streak.current}</span>
              <span className="type-body text-muted-foreground">{summary.streak.current === 1 ? "perfect day" : "perfect days"}</span>
            </p>
            <dl className="type-label grid grid-cols-2 gap-2 text-muted-foreground">
              <div>
                <dt>Best streak</dt>
                <dd className="type-body font-semibold text-foreground tabular-nums">{days(summary.streak.best)}</dd>
              </div>
              <div>
                <dt>Perfect days</dt>
                <dd className="type-body font-semibold text-foreground tabular-nums">{`${summary.perfectDays} of ${summary.scoredDays}`}</dd>
              </div>
            </dl>
            <p className="type-label text-muted-foreground">A perfect day meets every rule decided that day. Days with nothing to score are skipped.</p>
          </Card>
          <Card id="progress-period" title="Period score · Nov 2026">
            <p className="type-kpi tabular-nums">{pct(summary.periodScore)}</p>
            <ScoreBar value={summary.periodScore === null ? null : Math.round(summary.periodScore * 100)} label="Period score" ticks={false} />
            <p className="type-label text-muted-foreground tabular-nums">{`${summary.met} of ${summary.decided} rule checks met`}</p>
          </Card>
          <Card id="progress-today" title="Today's progress">
            <p className="type-kpi tabular-nums">
              {t.score.met}/{t.checks.length}
            </p>
            <ScoreBar value={Math.round((t.score.met / t.checks.length) * 100)} label="Today's progress" ticks={false} />
            <p className="type-label text-muted-foreground">{t.score.open ? `${t.score.open} open until the day ends` : "All rules decided"}</p>
          </Card>
        </div>

        <Card id="progress-checklist" title={`Today · ${t.label}`}>
          <div className="flex flex-col gap-4">
            {STAGES.map((stage) => {
              const inStage = PROGRESS_RULES.filter((r) => r.stage === stage.id);
              return (
                <div key={stage.id} className="flex flex-col gap-1">
                  <h3 className="type-card-title">{stage.label}</h3>
                  {inStage.length ? (
                    <ul className="flex flex-col">
                      {inStage.map((rule) => {
                        const check = t.checks.find((c) => c.rule === rule.id)!;
                        return (
                          <li key={rule.id} className="flex min-h-10 items-center justify-between gap-3 border-t border-border py-2">
                            <span className="flex flex-col">
                              <span className="type-body">{rule.title}</span>
                              {check.value ? <span className="type-label text-muted-foreground tabular-nums">{check.value}</span> : null}
                            </span>
                            <Outcome outcome={check.outcome} />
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

        <Card id="progress-heatmap" title="Progress tracker" aside={<span className="type-label text-muted-foreground">Day score: rules met ÷ rules decided</span>}>
          <div className="overflow-x-auto">
            <HeatMap cells={progressScoreHeatMap()} />
          </div>
          <p className="type-label flex items-center gap-1.5 text-muted-foreground">
            <span aria-hidden className="size-3 rounded-[3px] border border-dashed border-border" />
            Nothing to score (weekend, or no trade and no recorded plan)
          </p>
        </Card>
      </div>

      <section aria-labelledby="progress-rules" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="progress-rules" className="type-card-title">
            Current rules
          </h2>
          <Link href="/lab/progress/edit" className={buttonVariants({ variant: "outline" })}>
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
                    <Tooltip>
                      <TooltipTrigger className="rounded-sm text-left underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {r.rule.condition}
                      </TooltipTrigger>
                      <TooltipContent>Source: {r.rule.src}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Outcome outcome={r.today.outcome} />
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
          Follow rate = days met ÷ days decided. Journal by 07:00 has no recorded plan times before today, so only today counts. Under 10 decided days, figures are greyed.
        </p>
      </section>
    </div>
  );
}
