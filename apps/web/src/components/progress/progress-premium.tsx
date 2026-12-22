"use client";

import { Pencil } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { ScoreBar } from "@/components/charts/score-radar";
import { ScoreSparkline } from "@/components/charts/score-sparkline";
import { DayStateLegend, DayStateMark, HeatMap } from "@/components/heat-map";
import { InfoTip } from "@/components/info-tip";
import { DISCIPLINE_STREAK_TIP, DisciplineMark } from "@/components/progress/discipline-streak";
import { isSmallSample } from "@/components/sample-size";
import { buttonVariants } from "@/components/ui/button";
import { dayState, ruleMarks, scoreTrend, STAGES, type ProgressDay, type ProgressView, type RuleSummary } from "@/lib/progress/view";
import { cn } from "@/lib/utils";
import { Average, Card, CheckValue, days, journalCounts, Outcome, pct, todayNote } from "./progress-parts";

/** Where an open check is finished; the others close on their own when the day ends. */
const OPEN_HREF: Partial<Record<string, string>> = { "journal-by": "/today", "day-closed": "/today/close" };

/**
 * S6 · Progress preview (docs/design/premium-overhaul.md, item 6). The same figures as the current
 * page, rearranged: from 1,080px of content the summary, today's checklist and the history sit side
 * by side at 20 / 30 / 50; the history then marks how each day ended instead of shading its score,
 * and the rules table adds each rule's last decided days. Drawn only in the lab.
 */
export function PremiumProgress({ view }: { view: ProgressView }) {
  return (
    <div className="@container/progress" data-progress-preview="s6">
      <div className="flex flex-col gap-6">
        <div data-progress-panels className="grid grid-cols-1 gap-6 @min-[640px]/progress:grid-cols-2 @min-[1080px]/progress:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_minmax(0,5fr)]">
          <Summary view={view} />
          <Checklist view={view} />
          <History view={view} />
        </div>
        <Rules view={view} />
      </div>
    </div>
  );
}

function Summary({ view }: { view: ProgressView }) {
  const { summary } = view;
  return (
    <section aria-labelledby="progress-streak" className="card-surface flex min-h-80 flex-col gap-4 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="progress-streak" className="type-label flex items-center gap-1.5 text-muted-foreground">
          Discipline streak
          <InfoTip label="About the discipline streak" text={DISCIPLINE_STREAK_TIP} />
        </h2>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="type-kpi-hero tabular-nums">{summary.streak.current}</span>
          <span className="type-body text-muted-foreground">{summary.streak.current === 1 ? "day" : "days"}</span>
        </p>
        <p className="type-label flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground tabular-nums">
          {`Best ${days(summary.streak.best)}`}
          <DisciplineMark mark={summary.streak.mark} />
        </p>
      </div>
      <dl className="flex flex-col gap-4 border-t border-hairline pt-4">
        <div className="flex flex-col gap-1.5">
          <dt className="type-label text-muted-foreground">{`Period score · ${view.periodLabel}`}</dt>
          <dd className="type-figure tabular-nums">{pct(summary.periodScore)}</dd>
          <dd>
            <ScoreBar value={summary.periodScore === null ? null : Math.round(summary.periodScore * 100)} label="Period score" ticks={false} />
          </dd>
          <dd className="type-label text-muted-foreground tabular-nums">{`${summary.met} of ${summary.decided} decided checks met`}</dd>
          <dd className="type-label text-muted-foreground tabular-nums">{`All met on ${summary.perfectDays} of ${days(summary.scoredDays)}`}</dd>
        </div>
      </dl>
    </section>
  );
}

function Checklist({ view }: { view: ProgressView }) {
  const { today: t } = view;
  return (
    <Card
      id="progress-checklist"
      title={`Today · ${t.label}`}
      className="min-h-80"
      aside={
        <span className="type-body font-semibold tabular-nums">
          <span aria-hidden>
            {t.score.met}/{t.score.decided}
          </span>
          <span className="sr-only">{`${t.score.met} of ${t.score.decided} daily checks met`}</span>
        </span>
      }
    >
      <p className="type-label text-muted-foreground tabular-nums">{todayNote(t.score.met, t.score.decided, t.score.open, t.checks.length)}</p>
      <div className="flex flex-col gap-4">
        {STAGES.map((stage) => {
          const rows = view.rules.filter((r) => r.stage === stage.id && r.enabled).flatMap((rule) => {
            const check = t.checks.find((c) => c.rule === rule.id);
            return check ? [{ rule, check }] : [];
          });
          return (
            <div key={stage.id} className="flex flex-col">
              <h3 className="type-label pb-1 text-muted-foreground">{stage.label}</h3>
              {rows.length ? (
                <ul className="flex flex-col">
                  {rows.map(({ rule, check }) => {
                    const href = check.outcome === "open" ? OPEN_HREF[rule.id] : undefined;
                    return (
                      <li key={rule.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-t border-hairline py-2">
                        <span className="flex min-w-0 flex-col">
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
                <p className="type-body border-t border-hairline py-2 text-muted-foreground">No {stage.label} rules.</p>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/** How each day ended. Days still to come are left blank, so the map ends today. */
function History({ view }: { view: ProgressView }) {
  const trend = scoreTrend(view.days, view.today);
  const states = new Map(view.days.map((d) => [d.date, dayState(d)]));
  // A weekend you traded or journaled is scored too: its rows show only when there is one.
  const weekend = view.days.some((d) => !d.weekday && dayState(d) !== "none");
  return (
    <Card id="progress-heatmap" title="History" className="min-h-80 @min-[640px]/progress:col-span-2 @min-[1080px]/progress:col-span-1">
      <div
        className="overflow-x-auto pb-1 [--heat-cell:1.75rem] @min-[1080px]/progress:[--heat-cell:2rem] @min-[1500px]/progress:[--heat-cell:2.75rem]"
        // Opens on the latest weeks when it has to scroll (a phone).
        ref={(el) => {
          if (el) el.scrollLeft = el.scrollWidth;
        }}
      >
        <HeatMap cells={view.heatMap} states={states} weekdaysOnly={!weekend} size="fluid" />
      </div>
      <DayStateLegend />
      <div className="mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-t border-hairline pt-4">
        <dl className="flex flex-col gap-1">
          <dt className="type-label text-muted-foreground">30-day average</dt>
          <dd className="type-figure tabular-nums">{pct(trend.average)}</dd>
          <dd className="type-label text-muted-foreground tabular-nums">{trend.average === null ? "No scored days yet" : `Day score over ${days(trend.points.length)}`}</dd>
        </dl>
        <ScoreSparkline points={trend.points} className="max-w-full" />
      </div>
    </Card>
  );
}

/** A rule's last decided days as marks, oldest first, with the counts in words. */
function Trend({ rule, scored }: { rule: RuleSummary; scored: readonly ProgressDay[] }) {
  const marks = ruleMarks(scored, rule.rule.id);
  if (!marks.length) return <span className="type-label text-muted-foreground">No decided days</span>;
  const met = marks.filter((m) => m.met).length;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span aria-hidden className="inline-flex gap-0.5">
        {marks.map((m) => (
          <DayStateMark key={m.date} state={m.met ? "completed" : "missed"} className="size-3" />
        ))}
      </span>
      <span className="type-label whitespace-nowrap text-muted-foreground tabular-nums">
        {met} of last {marks.length}
      </span>
    </span>
  );
}

function Compliance({ rule }: { rule: RuleSummary }) {
  return (
    <span className="flex flex-col">
      <span className={cn("type-body font-semibold tabular-nums", isSmallSample(rule.decided) && "text-muted-foreground")}>
        {pct(rule.rate)} <span className="type-label font-normal text-muted-foreground">{`${rule.met} of ${days(rule.decided)}`}</span>
      </span>
      <Average average={rule.average} />
    </span>
  );
}

const HEAD = "type-label px-3 py-2 text-left font-normal text-muted-foreground first:pl-0 last:pr-0";
const CELL = "px-3 py-3 align-middle first:pl-0 last:pr-0";

function Rules({ view }: { view: ProgressView }) {
  const counts = journalCounts(view.days);
  const stage = (r: RuleSummary) => STAGES.find((s) => s.id === r.rule.stage)!.label;
  const condition = (r: RuleSummary) => (
    <span className="inline-flex items-center gap-1.5">
      {r.rule.condition}
      <InfoTip label={`About ${r.rule.title}`} text={`Source: ${r.rule.src}${r.rule.id === "journal-by" ? ` · On time ${counts.onTime} · late ${counts.late}` : ""}`} />
    </span>
  );
  return (
    <section aria-labelledby="progress-rules" className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="progress-rules" className="type-card-title">
          Rules
        </h2>
        <Link href={view.editHref as Route} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          <Pencil aria-hidden strokeWidth={1.5} />
          Edit rules
        </Link>
      </div>
      <table className="type-body w-full border-collapse @max-[799px]/progress:hidden">
        <caption className="sr-only">Your rules: condition, streak, compliance and last decided days</caption>
        <thead>
          <tr className="border-b border-hairline">
            <th scope="col" className={HEAD}>Rule</th>
            <th scope="col" className={HEAD}>Condition</th>
            <th scope="col" className={HEAD}>Streak</th>
            <th scope="col" className={HEAD}>Compliance</th>
            <th scope="col" className={HEAD}>Trend</th>
          </tr>
        </thead>
        <tbody>
          {view.summaries.map((r) => (
            <tr key={r.rule.id} className="border-b border-hairline last:border-b-0">
              <th scope="row" className={cn(CELL, "text-left font-medium")}>
                {r.rule.title}
                <span className="type-label block font-normal text-muted-foreground">{r.today ? stage(r) : `${stage(r)} · off`}</span>
              </th>
              <td className={cn(CELL, "text-muted-foreground")}>{condition(r)}</td>
              <td className={cn(CELL, "whitespace-nowrap tabular-nums")}>{days(r.streak)}</td>
              <td className={CELL}>
                <Compliance rule={r} />
              </td>
              <td className={CELL}>
                <Trend rule={r} scored={view.days} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Under 800px each rule is its own block: a five-column table would scroll sideways. */}
      <ul aria-label="Your rules" className="flex flex-col @min-[800px]/progress:hidden">
        {view.summaries.map((r) => (
          <li key={r.rule.id} className="flex flex-col gap-2 border-t border-hairline py-3">
            <div>
              <h3 className="type-body font-medium">{r.rule.title}</h3>
              <p className="type-label text-muted-foreground">{condition(r)}</p>
            </div>
            <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1.5">
              <dt className="type-label text-muted-foreground">Streak</dt>
              <dd className="type-body tabular-nums">{days(r.streak)}</dd>
              <dt className="type-label text-muted-foreground">Compliance</dt>
              <dd>
                <Compliance rule={r} />
              </dd>
              <dt className="type-label text-muted-foreground">Trend</dt>
              <dd>
                <Trend rule={r} scored={view.days} />
              </dd>
            </dl>
          </li>
        ))}
      </ul>
      <p className="type-label text-muted-foreground">
        Compliance = days met ÷ days decided. {view.footnote ? `${view.footnote} ` : ""}
        <InfoTip label="About greyed figures" text="Under 10 decided days, a rule's figures are greyed." />
      </p>
    </section>
  );
}
