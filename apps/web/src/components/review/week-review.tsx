"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CalendarCheck,
  Check,
  CheckCircle2,
  Eye,
  FlaskConical,
  Image as ImageIcon,
  NotebookPen,
  Pencil,
  Search,
  X,
} from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { APlusLaurel } from "@/components/a-plus-laurel";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { useLeaveGuard } from "@/components/editing/editing";
import { RuleBreakBadge } from "@/components/flags";
import { ExecutionStarsDisplay, GradeMark } from "@/components/grade-mark";
import { InfoTip } from "@/components/info-tip";
import { RuleMarks } from "@/components/review/rule-marks";
import { roundTo } from "@/lib/format";
import { GroupLines, InsightsSection } from "@/components/reports/recap-view";
import { pct, PlainText, ratio, SignedRText, signedR } from "@/components/reports/stat-parts";
import { isSmallRuleSample, isSmallSample, LowSamplePill, RULE_SAMPLE_NOTE, ruleCounts } from "@/components/sample-size";
import { PageTitle } from "@/components/shell/page-title";
import { PageToolbar } from "@/components/shell/page-toolbar";
import { TagChip } from "@/components/tag-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PrivacyToggle } from "@/components/view-mode-switch";
import { CALENDAR_SCALE_FLOOR_R, calendarTint } from "@/lib/calendar-tint";
import { verdictLabel } from "@/lib/grading/labels";
import { tagLabel } from "@/lib/tags/label";
import {
  isEmptyDraft,
  REVIEW_FIELDS,
  REVIEW_LINE_MAX,
  reviewProblems,
  type RepWeekReview,
  type ReviewDayTile,
  type ReviewDraft,
  type ReviewField,
  type ReviewMissedRule,
  type ReviewRuleOption,
  type ReviewSpotlightRecurringMistake,
  type ReviewSpotlightTrade,
  type SavedReview,
  type WeekChange,
} from "@/lib/review/week";
import { Unread } from "@/components/unread";
import { cn } from "@/lib/utils";
import { useViewMode } from "@/lib/view-mode";

/** Saving a review: the app's server action; the lab passes none and keeps the draft in the page. */
export type SaveReview = (monday: string, rev: number, draft: ReviewDraft) => Promise<{ ok: true; saved: SavedReview } | { ok: false; message: string }>;

const draftOf = (v: RepWeekReview): ReviewDraft =>
  v.saved
    ? { keep: v.saved.keep, stop: v.saved.stop, try: v.saved.try, watchRuleId: v.saved.watchRuleId }
    : // Not reviewed yet: the suggested rule is picked for you; saving is still yours to do.
      { keep: "", stop: "", try: "", watchRuleId: v.suggestion?.ruleId ?? null };

const FIELD_ICON: Record<ReviewField, typeof Check> = { keep: Check, stop: Ban, try: FlaskConical };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const linkCls = "type-label rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring";
const evidenceLinkCls =
  "type-label inline-flex items-center gap-1.5 rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-10";

function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Monday to Friday (W4 A): compact 5-row tinted weekday list below `sm` (eliminates the Friday
 * orphan and preserves full R precision), and 5-column tiles from `sm` up.
 */
function DayStrip({ days }: { days: readonly ReviewDayTile[] }) {
  const maxAbs = Math.max(CALENDAR_SCALE_FLOOR_R, ...days.map((d) => Math.abs(d.r ?? 0)));
  return (
    <ol aria-label="Monday to Friday" className="flex flex-col gap-1.5 sm:grid sm:grid-cols-5 sm:gap-2">
      {days.map((d) => {
        const tinted = d.r !== null && (d.result === "win" || d.result === "loss");
        const colour = d.result === "win" ? "var(--color-laurel)" : "var(--color-terracotta)";
        const said = [
          `${d.weekday} ${d.dom}`,
          d.trades ? `${plural(d.trades, "trade")}${d.r !== null ? `, ${signedR(d.r)}` : ""}` : "no trades",
          d.journaled === null ? "journal not read" : d.journaled ? "journaled" : "not journaled",
          d.disciplined === true ? "Daily checks met" : d.disciplined === false ? "streak broken" : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <li
            key={d.date}
            aria-label={said}
            className={cn(
              "flex min-h-10 items-center justify-between gap-3 rounded-md px-3 py-2 sm:min-h-[92px] sm:flex-col sm:items-stretch sm:justify-between sm:gap-2 sm:p-3",
              d.result === "breakeven" ? "outline-1 -outline-offset-1 outline-dotted outline-muted-foreground/60" : !tinted ? "bg-raised/60" : "",
            )}
            style={tinted ? { backgroundColor: `color-mix(in srgb, ${colour} ${(calendarTint(d.r!, maxAbs) * 100).toFixed(1)}%, transparent)` } : undefined}
          >
            <div aria-hidden className="flex w-14 shrink-0 items-baseline gap-1.5 sm:w-auto sm:justify-between sm:gap-1">
              <span className="type-label font-medium text-foreground">{d.weekday}</span>
              <span className={cn("type-micro tabular-nums", tinted ? "text-foreground" : "text-muted-foreground")}>{d.dom}</span>
            </div>
            <div aria-hidden className="flex flex-1 items-baseline justify-between gap-2 sm:flex-initial sm:flex-col sm:gap-0.5">
              <span className={cn("text-[13px] font-semibold tabular-nums sm:order-1 sm:text-sm", d.r === null ? "text-muted-foreground" : "text-foreground")}>
                {d.r === null ? "—" : signedR(d.r)}
              </span>
              {/* Ink on a tinted day, as the calendar (4.5:1 up to the strongest tint). */}
              <span className={cn("type-micro order-first sm:order-2", tinted ? "text-foreground" : "text-muted-foreground")}>
                {d.trades ? plural(d.trades, "trade") : "No trades"}
              </span>
            </div>
            <div aria-hidden className={cn("flex h-3.5 w-9 shrink-0 items-center justify-end gap-1.5 sm:w-auto sm:justify-start", tinted ? "text-foreground" : "text-muted-foreground")}>
              {d.journaled ? <NotebookPen strokeWidth={1.5} className="size-3.5" /> : null}
              {/* On a tinted day the cross is ink: ochre on the strongest loss tint falls under 3:1 (ui-reviewer). */}
              {d.disciplined === true ? (
                <Check strokeWidth={2} className="size-3.5 text-foreground" />
              ) : d.disciplined === false ? (
                <X strokeWidth={2.5} className={cn("size-3.5", tinted ? "text-foreground" : "text-ochre")} />
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** What the marks mean, once per card. */
function MarksKey() {
  return (
    <p className="type-micro flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
      <span className="inline-flex items-center gap-1">
        <span aria-hidden className="size-2 rounded-full bg-foreground/70" /> kept
      </span>
      <span className="inline-flex items-center gap-1">
        <X aria-hidden strokeWidth={2.5} className="size-3 text-ochre" /> missed
      </span>
      <span>one mark per graded trade</span>
    </p>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span className="type-figure">{value}</span>
        {note ? <span className="type-label text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

/** What changed since the week before, on one line (design plan step 6): plain ink, since up isn't always better. */
function ChangeLine({ change: c }: { change: WeekChange }) {
  const by = (d: number, said: string) => (Math.abs(d) < 1e-9 ? "the same" : `${d > 0 ? "up" : "down"} ${said}`);
  const netBy = c.netR ? roundTo(roundTo(c.netR.now, 2) - roundTo(c.netR.before, 2), 2) : 0; // from the figures as shown, so the line always adds up
  const scoreBy = c.discipline ? Math.round(c.discipline.now) - Math.round(c.discipline.before) : 0;
  const parts = [
    c.netR ? { name: "Net", change: by(netBy, `${Math.abs(netBy).toFixed(2)}R`), was: signedR(c.netR.before) } : null,
    c.discipline ? { name: "Discipline score", change: by(scoreBy, `${Math.abs(scoreBy)}`), was: `${Math.round(c.discipline.before)}` } : null,
    c.watched ? { name: "Rule you watched", change: `kept ${c.watched.now.kept} of ${c.watched.now.decided}`, was: `${c.watched.before.kept} of ${c.watched.before.decided}` } : null,
  ].filter((x) => x !== null);
  if (!parts.length) return null;
  return (
    <div className="type-label flex flex-wrap items-baseline gap-x-5 gap-y-1 text-muted-foreground">
      <p>Since the week before ({plural(c.trades.before, "trade")})</p>
      <ul className="contents">
        {parts.map((x) => (
          <li key={x.name} className="tabular-nums">
            {x.name} <span className="font-medium text-foreground">{x.change}</span>, was {x.was}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The week's results by model and setup, as the weekly recap gave them (design plan step 6). */
function Results({ results: r }: { results: NonNullable<RepWeekReview["results"]> }) {
  const small = isSmallSample(r.expectancyTrades);
  const anySmall = small || [...r.byModel, ...r.bySetup].some((l) => isSmallSample(l.trades));
  return (
    <section aria-labelledby="review-results" className="card-surface flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="review-results" className="type-card-title">
          Results
        </h2>
        {anySmall ? <LowSamplePill text="Figures from fewer than 10 trades are greyed." /> : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
        <Stat label="Win rate" value={<PlainText className={cn(small && "text-muted-foreground")}>{pct(r.winRatePct)}</PlainText>} />
        <Stat label="Profit factor (R)" value={<PlainText className={cn(small && "text-muted-foreground")}>{ratio(r.profitFactor)}</PlainText>} />
        <Stat label="Expectancy (R)" value={<SignedRText value={r.expectancyR} muted={small} />} note={`of ${r.expectancyTrades}`} />
      </dl>
      {r.byModel.length || r.bySetup.length ? (
        <div className="grid grid-cols-1 gap-x-8 gap-y-5 border-t border-border pt-4 2xl:grid-cols-2">
          {r.byModel.length ? <GroupLines title="By model" titleClass="sr-only" lines={r.byModel} /> : null}
          {r.bySetup.length ? <GroupLines title="By setup" titleClass="sr-only" lines={r.bySetup} /> : null}
        </div>
      ) : null}
    </section>
  );
}

/** The week as a picture: net and its hunt line, the days, the streak. Read only, from stored grades and the journal. */
function TheWeek({ v }: { v: RepWeekReview }) {
  const f = v.figures;
  const quiet = f.trades === 0;
  const subtitleParts = quiet
    ? ["No trades this week. Journaled days with no missed daily checks still count toward your streak."]
    : [
        `${plural(f.trades, "trade")} · net R after costs`,
        v.tradesWithoutR > 0 ? `${plural(v.tradesWithoutR, "trade")} without R left out of R figures` : null,
        v.discretionaryCount > 0 ? `+ ${v.discretionaryCount} discretionary, apart` : null,
      ].filter((p): p is string => Boolean(p));

  return (
    <section aria-labelledby="review-week" className="card-surface flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1">
          <h2 id="review-week" className="type-card-title">
            The week
          </h2>
          <p className="type-label text-muted-foreground">{subtitleParts.join(" · ")}</p>
        </div>
        {!quiet && f.net ? (
          <div className="flex flex-col items-start gap-0.5 sm:items-end">
            <p className="type-label text-muted-foreground">Net</p>
            <SignedRText value={f.net.r} className="type-kpi-hero" />
          </div>
        ) : null}
      </div>
      {v.change ? <ChangeLine change={v.change} /> : null}
      {v.curve.length >= 2 ? <CumulativeRChart className="h-[120px]" data={v.curve.map((p) => ({ day: p.label, r: p.r, cumulative: p.cumulative }))} /> : null}
      <DayStrip days={v.days} />
      <p className="type-micro flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <NotebookPen aria-hidden strokeWidth={1.5} className="size-3.5" /> Journaled
        </span>
        <span className="inline-flex items-center gap-1">
          <Check aria-hidden strokeWidth={2} className="size-3.5 text-foreground" /> Daily checks met
        </span>
        <span className="inline-flex items-center gap-1">
          <X aria-hidden strokeWidth={2} className="size-3.5 text-ochre" /> Streak broken
        </span>
      </p>
      {f.journalRead ? null : <Unread what="Your journal" detail="The days and your streak are left out." />}
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-4">
        <Stat label="Discipline streak" value={f.journalRead ? f.streak.current : "—"} note={f.journalRead ? `best ${f.streak.best}` : undefined} />
        <Stat label="Daily checks met" value={f.journalRead ? `${f.disciplined} of 5` : "—"} />
        <Stat label="Journaled days" value={f.journalRead ? `${f.journaled} of 5` : "—"} />
        {quiet ? null : (
          <Stat
            label="Discipline score"
            value={f.discipline.score === null ? "—" : Math.round(f.discipline.score)}
            note={v.ungradedCount > 0 ? `of ${f.discipline.graded} graded` : `of ${f.discipline.graded} graded`}
          />
        )}
      </dl>
      {v.ungradedCount > 0 ? (
        <div role="note" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg bg-raised/70 px-3.5 py-2.5">
          <p className="type-label flex items-center gap-2 text-foreground">
            <AlertTriangle aria-hidden strokeWidth={1.75} className="size-4 shrink-0 text-ochre" />
            <span>
              {v.ungradedCount} of {f.trades} {f.trades === 1 ? "trade" : "trades"} not graded yet
            </span>
          </p>
          {v.gradeHref ? (
            <Link href={v.gradeHref as Route} className={cn(linkCls, "max-sm:inline-flex max-sm:min-h-10 max-sm:items-center")}>
              Grade remaining
            </Link>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Evidence links and 1-line note excerpt (W3 A; note excerpt redacted in privacy mode). */
function TradeEvidenceStrip({ trade, privacy }: { trade: ReviewSpotlightTrade; privacy: boolean }) {
  const { hasNote, noteExcerpt, screenshotCount } = trade.evidence;
  const hasAny = hasNote || screenshotCount > 0;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5">
        <Link prefetch={false} href={trade.strategyHref as Route} className={evidenceLinkCls}>
          Open trade
        </Link>
        {hasNote ? (
          <Link prefetch={false} href={trade.notesHref as Route} className={evidenceLinkCls}>
            <NotebookPen aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
            Note
          </Link>
        ) : null}
        {screenshotCount > 0 ? (
          <Link prefetch={false} href={trade.attachmentsHref as Route} className={evidenceLinkCls}>
            <ImageIcon aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
            Screenshots ({screenshotCount})
          </Link>
        ) : null}
        {!hasAny ? (
          <span className="type-label text-muted-foreground">
            {trade.evidenceUnavailable ? "Notes and screenshots unavailable" : "No note or screenshots attached"}
          </span>
        ) : null}
      </div>
      {hasNote && (privacy || noteExcerpt) ? (
        privacy ? (
          <p className="type-label text-muted-foreground">Note excerpt hidden in privacy mode.</p>
        ) : (
          <p className="type-label line-clamp-1 text-muted-foreground">“{noteExcerpt}”</p>
        )
      ) : null}
    </div>
  );
}

/** Shared trade headline row: link, R figure, objective grade mark, optional moonlight execution stars. */
function SpotlightTradeHeadline({ trade }: { trade: ReviewSpotlightTrade }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <Link
        prefetch={false}
        href={trade.href as Route}
        className="rounded-sm text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        {trade.title}
      </Link>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {trade.r === null ? (
          <span className="type-label text-muted-foreground">No R</span>
        ) : (
          <SignedRText value={trade.r} className="text-sm font-semibold" />
        )}
        {trade.letter || trade.score ? <GradeMark letter={trade.letter} score={trade.score} size="sm" /> : null}
        {trade.executionStars !== null ? <ExecutionStarsDisplay stars={trade.executionStars} size="sm" /> : null}
      </div>
    </div>
  );
}

/** C05 dual-figure cost line for the recurring mistake slot, aligned with active window population. */
function RecurringMistakeCostLine({ mistake: m }: { mistake: ReviewSpotlightRecurringMistake }) {
  if (m.withR === 0) {
    return (
      <p className="type-label tabular-nums text-muted-foreground">
        {plural(m.trades, "trade")} · no R available
      </p>
    );
  }
  const smallActual = isSmallSample(m.withR);
  const smallComparison = smallActual || isSmallSample(m.cleanTrades);
  const countText = m.withR < m.trades ? `${m.withR} with R of ${m.trades}` : plural(m.trades, "trade");
  return (
    <p className="type-label flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-muted-foreground">
      <span>
        Actual <SignedRText value={m.netR} muted={smallActual} className="font-medium" /> ({countText})
      </span>
      <span aria-hidden>·</span>
      {m.cleanTrades === 0 || m.cleanAvgR === null ? (
        <span>no clean baseline in this window</span>
      ) : m.costR !== null && m.costR < 0 ? (
        <span>
          <span className={cn("font-medium tabular-nums", smallComparison ? "text-muted-foreground" : "text-terracotta")}>
            {signedR(m.costR)}
          </span>{" "}
          vs clean baseline ({signedR(m.cleanAvgR)}, n = {m.cleanTrades})
        </span>
      ) : m.costR !== null && m.costR > 0 ? (
        <span>
          outperformed clean baseline ({signedR(m.cleanAvgR)}, n = {m.cleanTrades})
        </span>
      ) : (
        <span>
          same as clean baseline ({signedR(m.cleanAvgR)}, n = {m.cleanTrades})
        </span>
      )}
    </p>
  );
}

/**
 * Focused behavioural spotlight (`#172`, confirmed W1 A · W2 B · W3 A):
 * max 3 deduplicated slots (Profitable rule break, Disciplined loss, Recurring mistake).
 * Absent categories are omitted completely.
 */
function TradesToLookAt({ v }: { v: RepWeekReview }) {
  const privacy = useViewMode((s) => s.mode === "privacy");
  const router = useRouter();
  useEffect(() => {
    // Fetch the omitted excerpts only after privacy is turned off.
    if (v.excerptsHidden && useViewMode.getState().mode !== "privacy") router.refresh();
  }, [privacy, router, v.excerptsHidden]);
  const { profitableRuleBreak: lucky, disciplinedLoss: goodLoss, recurringMistake: mistake } = v.spotlight;
  if (!lucky && !goodLoss && !mistake) return null;
  const gradedOfTotal = Math.max(0, v.figures.trades - v.ungradedCount);

  return (
    <section aria-labelledby="review-examples" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="review-examples" className="type-card-title">
          Trades to look at
        </h2>
        {v.ungradedCount > 0 ? (
          <p className="type-label text-muted-foreground">
            From {gradedOfTotal} of {v.figures.trades} graded trades
          </p>
        ) : null}
      </div>

      <ul className="flex flex-col divide-y divide-border">
        {lucky ? (
          <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-ochre" />
                <span className="type-label font-medium text-foreground">Profitable rule break</span>
              </span>
              {lucky.count > 1 ? <span className="type-label tabular-nums text-muted-foreground">· 1 of {lucky.count}</span> : null}
            </div>
            <SpotlightTradeHeadline trade={lucky.trade} />
            {lucky.trade.breakReason ? (
              <div className="flex flex-wrap items-center gap-2">
                <RuleBreakBadge />
                <span className="type-label text-muted-foreground">{lucky.trade.breakReason}</span>
              </div>
            ) : null}
            <TradeEvidenceStrip trade={lucky.trade} privacy={privacy} />
          </li>
        ) : null}

        {goodLoss ? (
          <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="type-label font-medium text-foreground">Disciplined loss</span>
              {goodLoss.trade.allKept ? (
                <span className="type-micro inline-flex items-center gap-1 rounded-[6px] border border-[var(--control-border)] bg-raised px-1.5 py-0.5 text-foreground">
                  {verdictLabel("ok", goodLoss.trade.score)}
                  {goodLoss.trade.aPlus ? <APlusLaurel size={12} /> : null}
                </span>
              ) : (
                <span className="type-micro inline-flex items-center gap-1 rounded-[6px] border border-[var(--control-border)] bg-raised px-1.5 py-0.5 text-muted-foreground">
                  {verdictLabel("ok", goodLoss.trade.score)}
                  {goodLoss.trade.score ? ` · ${goodLoss.trade.score.passed}/${goodLoss.trade.score.total}` : ""}
                </span>
              )}
              {goodLoss.count > 1 ? <span className="type-label tabular-nums text-muted-foreground">· 1 of {goodLoss.count}</span> : null}
            </div>
            <SpotlightTradeHeadline trade={goodLoss.trade} />
            {goodLoss.trade.setupContext ? <p className="type-label text-muted-foreground">{goodLoss.trade.setupContext}</p> : null}
            <TradeEvidenceStrip trade={goodLoss.trade} privacy={privacy} />
          </li>
        ) : null}

        {mistake ? (
          <li className="flex flex-col gap-2.5 py-4 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="type-label font-medium text-foreground">Recurring mistake</span>
              <TagChip category="mistakes" value={mistake.value} description={mistake.description ?? undefined} />
              <span className="type-label tabular-nums text-muted-foreground">
                {mistake.window === "week"
                  ? `× ${mistake.thisWeekTrades} this week`
                  : `× ${mistake.thisWeekTrades} this week · ${ordinal(mistake.trades)} time in 4 weeks`}
              </span>
            </div>
            <RecurringMistakeCostLine mistake={mistake} />
            <div className="flex flex-col gap-2 rounded-lg bg-raised/60 px-3 py-2.5">
              {mistake.alreadyShownAbove ? (
                <p className="type-label text-muted-foreground">
                  Shown above:{" "}
                  <Link href={mistake.trade.href as Route} className={linkCls}>
                    {mistake.trade.title}
                  </Link>
                </p>
              ) : (
                <>
                  <SpotlightTradeHeadline trade={mistake.trade} />
                  <TradeEvidenceStrip trade={mistake.trade} privacy={privacy} />
                </>
              )}
            </div>
            {mistake.drillDownHref ? (
              <Link prefetch={false} href={mistake.drillDownHref as Route} className={cn(evidenceLinkCls, "self-start")}>
                View all {mistake.trades} trades with {tagLabel(mistake.value)}
                <ArrowUpRight aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
              </Link>
            ) : null}
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function RuleName({ row }: { row: ReviewMissedRule }) {
  return (
    <span className="text-sm">
      {row.model ? <span className="text-muted-foreground">{row.model} · </span> : null}
      {row.text}
    </span>
  );
}

/** The rules missed this week as cost bars (rule cost in R), each with kept/missed counts (C01) and marks per trade. */
function RulesMissed({ v }: { v: RepWeekReview }) {
  const how = `Rule cost = (average R when missed − average R when kept) × misses, over ${plural(v.graded, "graded trade")} this week, discretionary left out. ${RULE_SAMPLE_NOTE}`;
  // Never under a 2R scale, so a small miss draws a small bar (as the calendar's tint).
  const worst = Math.max(CALENDAR_SCALE_FLOOR_R, ...v.missedRules.map((r) => Math.abs(r.costR ?? 0)));
  const rowCounts = (row: ReviewMissedRule) => ({ kept: Math.max(0, row.applied - row.missed), missed: row.missed });
  const hasSmall = isSmallSample(v.graded) || v.missedRules.some((r) => isSmallRuleSample(rowCounts(r)));
  return (
    <section aria-labelledby="review-missed" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="review-missed" className="type-card-title">
          Rules you missed
        </h2>
        <InfoTip label="How rule cost is worked out" text={how} />
        {hasSmall ? <LowSamplePill text={RULE_SAMPLE_NOTE} /> : null}
      </div>
      {v.missedRules.length || v.missedNoCost.length ? <MarksKey /> : null}
      {!v.missedRules.length && !v.missedNoCost.length ? (
        <p className="type-label text-muted-foreground">{v.graded ? "You kept every rule on your graded trades." : "No graded trades this week."}</p>
      ) : null}
      {v.missedRules.length ? (
        <ul className="flex flex-col gap-4">
          {v.missedRules.map((row) => {
            const cost = row.costR ?? 0;
            const counts = rowCounts(row);
            const rowSmall = isSmallRuleSample(counts);
            return (
              <li key={row.id} className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-4">
                  <RuleName row={row} />
                  <span className={cn("shrink-0 text-sm font-semibold tabular-nums", rowSmall ? "text-muted-foreground" : "text-terracotta")}>{signedR(cost)}</span>
                </div>
                <div aria-hidden className="h-2 w-full rounded-full bg-raised">
                  <div className={cn("h-2 rounded-full", rowSmall ? "bg-terracotta/60" : "bg-terracotta")} style={{ width: `${Math.max(4, (Math.abs(cost) / worst) * 100)}%` }} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <RuleMarks marks={row.marks} />
                  <span className="type-micro tabular-nums text-muted-foreground">{ruleCounts(counts)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {v.missedNoCost.length ? (
        <div className={cn("flex flex-col gap-2", v.missedRules.length && "border-t border-border pt-3")}>
          <p className="type-label text-muted-foreground">Missed, but it cost nothing this time. Luck, not an edge.</p>
          <ul className="flex flex-col gap-2">
            {v.missedNoCost.map((row) => {
              const counts = rowCounts(row);
              return (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <RuleName row={row} />
                  <span className="flex items-center gap-2">
                    <RuleMarks marks={row.marks} />
                    <span className="type-micro tabular-nums text-muted-foreground">{ruleCounts(counts)}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/**
 * Remaining rule breaks, recurring mistakes and costliest mistake (W1 A deduplication):
 * omits items already covered in `Trades to look at`, and hides the card entirely when nothing remains.
 */
function BreaksAndMistakes({ v }: { v: RepWeekReview }) {
  const chip = (value: string) => <TagChip category="mistakes" value={value} description={v.mistakeDescriptions[value]} />;
  const spotlightIds = new Set<string>([
    ...(v.spotlight.profitableRuleBreak ? [v.spotlight.profitableRuleBreak.trade.id] : []),
    ...(v.spotlight.disciplinedLoss ? [v.spotlight.disciplinedLoss.trade.id] : []),
    ...(v.spotlight.recurringMistake ? [v.spotlight.recurringMistake.trade.id] : []),
  ]);
  const spotlightMistake = v.spotlight.recurringMistake?.value ?? null;
  const remainingBreaks = v.ruleBreaks.filter((t) => !spotlightIds.has(t.id));
  const remainingRecurring = v.recurringMistakes.filter((m) => m.value !== spotlightMistake);
  const fix = v.fixFirst?.kind === "cost" && v.fixFirst.value !== spotlightMistake ? v.fixFirst : null;
  const noBaseline = v.fixFirst?.kind === "no-baseline" && !v.spotlight.recurringMistake;
  if (!remainingBreaks.length && !remainingRecurring.length && !fix && !noBaseline) return null;

  const hasSpotlightOverlap = Boolean(v.spotlight.profitableRuleBreak || v.spotlight.recurringMistake);
  return (
    <section aria-labelledby="review-breaks" className="card-surface flex flex-col gap-4 p-5">
      <h2 id="review-breaks" className="type-card-title">
        {hasSpotlightOverlap ? "Other rule breaks and mistakes" : "Rule breaks and mistakes"}
      </h2>
      {remainingBreaks.length ? (
        <ul className="flex flex-col gap-3">
          {remainingBreaks.map((t) => (
            <li key={t.id} className="flex flex-col gap-1 text-sm">
              <span className="flex items-center justify-between gap-3">
                <Link href={t.href as Route} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  {t.title}
                </Link>
                <SignedRText value={t.r} />
              </span>
              <span className="flex flex-col items-start gap-1">
                <RuleBreakBadge />
                <span className="type-label text-muted-foreground">{t.reason}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : !hasSpotlightOverlap ? (
        <p className="type-label text-muted-foreground">No rule breaks.</p>
      ) : null}
      {remainingRecurring.length ? (
        <div className="flex flex-col gap-1.5">
          <p className="type-label text-muted-foreground">Recurring mistakes</p>
          <ul className="flex flex-wrap gap-2">
            {remainingRecurring.map((m) => (
              <li key={m.value} className="inline-flex items-center gap-1.5">
                {chip(m.value)}
                <span className="type-label text-muted-foreground">× {m.trades}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fix ? (
        <div className="flex flex-col gap-1.5 text-sm">
          <div className="type-label flex flex-wrap items-center gap-2 text-muted-foreground">
            Costliest mistake
            <InfoTip
              label="How mistake cost is worked out"
              text="Difference = actual net R minus the clean average for each tagged trade with R. Clean trades are graded trades with R, no mistake tags, no rule break and no missed hard rule. A trade can have several mistake tags."
            />
            {chip(fix.value)}
            <span>{plural(fix.trades, "trade")} with R</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {/* The recap carries the difference and its full-precision baseline. Round only for display. */}
            <span>
              Actual net <SignedRText value={fix.costR + fix.cleanAvgR * fix.trades} muted={isSmallSample(fix.trades)} className="font-medium" />
            </span>
            <span>
              Difference vs clean{" "}
              <span className={cn("font-medium tabular-nums", isSmallSample(fix.trades) || isSmallSample(fix.cleanTrades) ? "text-muted-foreground" : "text-terracotta")}>
                {signedR(fix.costR)}
              </span>
            </span>
          </div>
          <p className="type-label text-muted-foreground">
            Clean baseline · {signedR(fix.cleanAvgR)} per trade · {plural(fix.cleanTrades, "trade")}
          </p>
        </div>
      ) : noBaseline ? (
        <p className="type-label text-muted-foreground">Mistake comparison unavailable. No clean graded trades with R this week.</p>
      ) : null}
    </section>
  );
}

function RuleRadio({ name, option, checked, onPick }: { name: string; option: ReviewRuleOption | null; checked: boolean; onPick: (id: string | null) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2 rounded-md px-1.5 py-1 hover:bg-raised has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring">
      <input type="radio" name={name} checked={checked} onChange={() => onPick(option?.id ?? null)} className="mt-1 size-3.5 shrink-0 accent-foreground outline-none" />
      <span className={cn("text-sm", !option && "text-muted-foreground")}>{option ? option.text : "No rule"}</span>
    </label>
  );
}

/**
 * The rule picked for next week as a focus card: its reason, this week's marks, "Choose another",
 * clean/quiet-week carry-over helper, and a client-side filter when > 12 rules exist (W5 A).
 */
function WatchPicker({ v, value, onChange }: { v: RepWeekReview; value: string | null; onChange: (id: string | null) => void }) {
  const base = useId();
  const [choosing, setChoosing] = useState(false);
  const [query, setQuery] = useState("");
  const picked = v.rules.find((r) => r.id === value) ?? null;
  const missedById = useMemo(() => new Map([...v.missedRules, ...v.missedNoCost].map((r) => [r.id, r])), [v.missedRules, v.missedNoCost]);
  const marks = picked ? (missedById.get(picked.id)?.marks ?? null) : null;
  // The models of the rules you missed this week come first, then the rest in their own order.
  const models = useMemo(() => {
    const all = [...new Set(v.rules.map((r) => r.model))];
    const ruleModel = new Map(v.rules.map((r) => [r.id, r.model]));
    const first = new Set([...missedById.keys()].map((id) => ruleModel.get(id)).filter((m): m is string => !!m));
    return [...all.filter((m) => first.has(m)), ...all.filter((m) => !first.has(m))];
  }, [v.rules, missedById]);

  const showFilter = v.rules.length > 12;
  const needle = query.trim().toLowerCase();
  const filteredModels = useMemo(() => {
    if (!needle) return models.map((model) => ({ model, rules: v.rules.filter((r) => r.model === model) }));
    return models
      .map((model) => ({
        model,
        rules: v.rules.filter((r) => r.model === model && (r.text.toLowerCase().includes(needle) || r.model.toLowerCase().includes(needle))),
      }))
      .filter((group) => group.rules.length > 0);
  }, [models, v.rules, needle]);

  const isSuggestion = !!picked && v.suggestion?.ruleId === picked.id;
  const canCarryOver = !v.suggestion && v.lastWatch !== null && value !== v.lastWatch.rule.id && v.rules.some((r) => r.id === v.lastWatch!.rule.id);

  return (
    <div role="group" aria-labelledby={`${base}-title`} className="flex flex-col gap-2 border-t border-border pt-4">
      <p id={`${base}-title`} className="type-label font-medium text-foreground">
        One rule to watch next week
      </p>
      <div className="flex flex-col gap-2 rounded-lg bg-raised p-4">
        {picked ? (
          <>
            <p className="flex items-start gap-2">
              <Eye aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="type-body font-medium">{picked.text}</span>
            </p>
            <p className="type-label text-muted-foreground">
              {picked.model}
              {isSuggestion ? ` · Suggested. ${v.suggestion!.reason}` : ""}
            </p>
            <p className="type-micro flex items-center gap-2 text-muted-foreground">
              This week {marks ? <RuleMarks marks={marks} /> : <span>not missed</span>}
            </p>
          </>
        ) : (
          <p className="type-label text-muted-foreground">
            {v.suggestion ? "No rule picked." : v.graded ? "You kept every rule you graded this week, so nothing is suggested." : "No graded trades this week, so nothing is suggested."}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            type="button"
            aria-expanded={choosing}
            aria-controls={`${base}-list`}
            onClick={() => {
              setChoosing((c) => {
                if (c) setQuery("");
                return !c;
              });
            }}
            className={cn(linkCls, "max-sm:min-h-10")}
          >
            {choosing ? "Done choosing" : picked ? "Choose another" : "Choose a rule"}
          </button>
          {v.suggestion && value !== v.suggestion.ruleId ? (
            <button type="button" onClick={() => onChange(v.suggestion!.ruleId)} className={cn(linkCls, "max-sm:min-h-10")}>
              Use the suggestion
            </button>
          ) : null}
          {canCarryOver ? (
            <button type="button" onClick={() => onChange(v.lastWatch!.rule.id)} className={cn(linkCls, "max-sm:min-h-10")}>
              Keep watching last week&apos;s rule
            </button>
          ) : null}
        </div>
      </div>
      {choosing ? (
        <div className="flex flex-col gap-2 rounded-lg border border-border p-3">
          {showFilter ? (
            <div className="relative">
              <Search aria-hidden strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                role="searchbox"
                value={query}
                onChange={(e) => setQuery(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
                placeholder="Filter rules…"
                aria-label="Filter rules"
                className="h-8 pr-7 pl-8 text-sm"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear rule filter"
                  onClick={() => setQuery("")}
                  className="absolute top-1/2 right-1.5 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X aria-hidden strokeWidth={1.75} className="size-3.5" />
                </button>
              ) : null}
            </div>
          ) : null}
          <div id={`${base}-list`} role="radiogroup" aria-label="Rule to watch" className="flex max-h-72 flex-col gap-3 overflow-y-auto">
            {!needle ? <RuleRadio name={`${base}-rule`} option={null} checked={value === null} onPick={onChange} /> : null}
            {filteredModels.length ? (
              filteredModels.map(({ model, rules }) => (
                <div key={model} className="flex flex-col gap-1">
                  <p className="type-micro text-muted-foreground">{model}</p>
                  {rules.map((r) => (
                    <RuleRadio key={r.id} name={`${base}-rule`} option={r} checked={value === r.id} onPick={onChange} />
                  ))}
                </div>
              ))
            ) : (
              <p className="type-label px-1.5 py-2 text-muted-foreground">No matching rules.</p>
            )}
          </div>
        </div>
      ) : null}
      <p className="type-label text-muted-foreground">Next week&apos;s Today card shows it, with a mark for each graded trade.</p>
    </div>
  );
}

/** Your answer: Keep, Stop and Try as three prompts, and one rule to watch. Saving is explicit; a saved review reads as a note until Edit. */
function YourReview({ v, onSave, onSavedChange }: { v: RepWeekReview; onSave?: SaveReview; onSavedChange?: (isSaved: boolean) => void }) {
  const base = useId();
  const [saved, setSaved] = useState<SavedReview | null>(v.saved);
  const [editing, setEditing] = useState(!v.saved);
  const [draft, setDraft] = useState<ReviewDraft>(() => draftOf(v));
  const [touched, setTouched] = useState<Partial<Record<string, boolean>>>({});
  const [status, setStatus] = useState<{ readonly text: string; readonly warn?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // The first save of a week is an earned moment: one brass sweep (design-direction §5.5).
  const [swept, setSwept] = useState(0);
  const firstField = useRef<HTMLInputElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const ruleIds = useMemo(() => new Set(v.rules.map((r) => r.id)), [v.rules]);
  const problems = reviewProblems(draft, ruleIds);
  const hasProblem = Object.keys(problems).length > 0;
  const fieldRefs = useRef<(HTMLInputElement | null)[]>([]);
  const start = saved ? draftOf({ ...v, saved }) : draftOf(v);
  const dirty = editing && (draft.keep !== start.keep || draft.stop !== start.stop || draft.try !== start.try || draft.watchRuleId !== start.watchRuleId);
  // Leaving with an unsaved review asks first, as Today's plan does; the "Write your review" jump never asks.
  useLeaveGuard(dirty, { message: "Your review isn't saved. Leave without saving?", allow: (href) => href.startsWith("#") });
  // "Review saved." is announced once, then cleared.
  useEffect(() => {
    if (status?.text !== "Review saved.") return;
    const t = setTimeout(() => setStatus(null), 4000);
    return () => clearTimeout(t);
  }, [status]);
  const watched = v.rules.find((r) => r.id === saved?.watchRuleId) ?? null;

  async function save() {
    setTouched({ keep: true, stop: true, try: true, watch: true });
    if (hasProblem || busy) return;
    if (isEmptyDraft(draft)) {
      setStatus({ text: "Write a line or pick a rule to save the review.", warn: true });
      firstField.current?.focus();
      return;
    }
    const clean = { keep: draft.keep.trim(), stop: draft.stop.trim(), try: draft.try.trim(), watchRuleId: draft.watchRuleId };
    const first = !saved;
    setBusy(true);
    const res = onSave ? await onSave(v.monday, saved?.rev ?? 0, clean) : { ok: true as const, saved: { ...clean, savedLabel: "just now (lab: nothing is stored)", rev: (saved?.rev ?? 0) + 1 } };
    setBusy(false);
    if (!res.ok) {
      setStatus({ text: res.message, warn: true });
      return;
    }
    setSaved(res.saved);
    onSavedChange?.(true);
    setDraft(clean);
    setEditing(false);
    if (first) setSwept((s) => s + 1);
    setStatus({ text: "Review saved." });
    // Focus follows the page: the Edit button that replaces the form.
    requestAnimationFrame(() => editButton.current?.focus());
  }

  return (
    <section
      id="review-yours"
      aria-labelledby="review-yours-title"
      className="card-surface relative flex flex-col gap-5 overflow-hidden p-5 xl:sticky xl:top-6"
    >
      {/* The sweep is its own layer, remounted per first save, so the form never remounts. */}
      {swept > 0 ? <span key={swept} aria-hidden className="moment-sweep pointer-events-none absolute inset-0 overflow-hidden" /> : null}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="review-yours-title" className="type-card-title">
          Your review
        </h2>
        {saved && !editing ? (
          <p className="type-label inline-flex items-center gap-1.5 text-muted-foreground">
            <CheckCircle2 aria-hidden strokeWidth={1.5} className="size-4 text-foreground" />
            Week reviewed · {saved.savedLabel}
          </p>
        ) : null}
      </div>

      {editing ? (
        <form
          id="review-yours-form"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {REVIEW_FIELDS.map((f, i) => {
            const problem = touched[f.id] ? problems[f.id] : undefined;
            const Icon = FIELD_ICON[f.id];
            return (
              <div key={f.id} className="flex flex-col gap-1.5">
                <label htmlFor={`${base}-${f.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span aria-hidden className="inline-flex size-6 items-center justify-center rounded-md bg-raised text-foreground">
                    <Icon strokeWidth={1.75} className="size-3.5" />
                  </span>
                  <span className="type-label font-medium text-foreground">{f.label}</span>
                  <span className="type-label text-muted-foreground">{f.hint}</span>
                </label>
                <Input
                  id={`${base}-${f.id}`}
                  ref={(el) => {
                    fieldRefs.current[i] = el;
                    if (i === 0) firstField.current = el;
                  }}
                  value={draft[f.id]}
                  onChange={(e) => {
                    // One line: a pasted line break becomes a space.
                    const value = e.currentTarget.value.replace(/[\r\n]+/g, " ");
                    setDraft((d) => ({ ...d, [f.id]: value }));
                  }}
                  onKeyDown={(e) => {
                    // One line each: Enter moves to the next field, and saves from the last (ux-reviewer).
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      const next = fieldRefs.current[i + 1];
                      if (next) next.focus();
                      else void save();
                    }
                  }}
                  onBlur={() => setTouched((t) => ({ ...t, [f.id]: true }))}
                  maxLength={REVIEW_LINE_MAX}
                  className="h-9"
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={problem ? `${base}-${f.id}-problem` : undefined}
                />
                {draft[f.id].length >= REVIEW_LINE_MAX - 80 ? (
                  <span className="type-micro self-end tabular-nums text-muted-foreground">
                    {draft[f.id].length}/{REVIEW_LINE_MAX}
                  </span>
                ) : null}
                {problem ? (
                  <span id={`${base}-${f.id}-problem`} className="type-label text-warn">
                    {problem}
                  </span>
                ) : null}
              </div>
            );
          })}

          <WatchPicker v={v} value={draft.watchRuleId} onChange={(id) => setDraft((d) => ({ ...d, watchRuleId: id }))} />

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" aria-disabled={busy || undefined}>
              {busy ? "Saving…" : saved ? "Save changes" : "Save review"}
            </Button>
            {saved ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDraft(draftOf({ ...v, saved }));
                  setTouched({});
                  setStatus(null);
                  setEditing(false);
                  requestAnimationFrame(() => editButton.current?.focus());
                }}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </form>
      ) : saved ? (
        <div className="flex flex-col gap-4">
          <dl className="flex flex-col gap-3">
            {REVIEW_FIELDS.map((f) => {
              const Icon = FIELD_ICON[f.id];
              return (
                <div key={f.id} className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-3 gap-y-0.5">
                  <dt className="type-label col-span-2 flex items-center gap-3 text-muted-foreground">
                    <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-md bg-raised text-foreground">
                      <Icon strokeWidth={1.75} className="size-3.5" />
                    </span>
                    {f.label}
                  </dt>
                  <dd className={cn("type-body col-start-2", !saved[f.id] && "text-muted-foreground")}>{saved[f.id] || "Nothing written"}</dd>
                </div>
              );
            })}
          </dl>
          <div className="flex flex-col gap-1 rounded-lg bg-raised p-4">
            <p className="type-label text-muted-foreground">Rule to watch next week</p>
            {watched ? (
              <p className="type-body flex items-start gap-2">
                <Eye aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>
                  {watched.text} <span className="text-muted-foreground">({watched.model})</span>
                </span>
              </p>
            ) : (
              <p className="type-body text-muted-foreground">No rule</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              ref={editButton}
              id="review-yours-edit"
              variant="outline"
              onClick={() => {
                setEditing(true);
                setStatus(null);
                requestAnimationFrame(() => firstField.current?.focus());
              }}
            >
              <Pencil aria-hidden strokeWidth={1.5} /> Edit
            </Button>
          </div>
        </div>
      ) : null}
      {/* One live region for both states, always on the page, so a save is announced (ux-reviewer). */}
      <p role="status" className={cn("type-label", status?.warn ? "text-warn" : "text-muted-foreground")}>
        {status?.text}
      </p>
    </section>
  );
}

/** The weeks around this one as chips, newest first, each marked reviewed or not. */
function WeekPicker({ v }: { v: RepWeekReview }) {
  if (v.weeks.length < 2) return null;
  return (
    <nav aria-label="Weeks" className="-mx-1 overflow-x-auto px-1 py-1">
      <ul className="flex items-center gap-2">
        {v.weeks.map((w) => (
          <li key={w.monday}>
            <Link
              href={w.href as Route}
              aria-current={w.current ? "page" : undefined}
              aria-label={`Week of ${w.label}, ${w.reviewed ? "reviewed" : "not reviewed"}`}
              title={`Week of ${w.label} · ${w.reviewed ? "reviewed" : "not reviewed"}`}
              className={cn(
                "type-label inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background max-sm:min-h-10",
                w.current ? "chip-on font-semibold" : "chip-off text-foreground hover:bg-raised",
              )}
            >
              {w.reviewed ? (
                <Check aria-hidden strokeWidth={2} className="size-3.5" />
              ) : (
                <span aria-hidden className={cn("size-1.5 rounded-full", w.current ? "bg-foreground" : "bg-muted-foreground/70")} />
              )}
              {w.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Compact label for a missed trade link in LastWatch ("18 Nov (EUR/USD short)"). */
function missLinkLabel(title: string): string {
  const parts = title.split(" · ");
  return parts.length >= 2 ? `${parts[0]} (${parts[1]})` : title;
}

/** Closing the loop: how last week's rule to watch went this week, with missed-trade evidence and link back. */
function LastWatch({ v }: { v: RepWeekReview }) {
  const w = v.lastWatch;
  if (!w) return null;
  const missedCount = w.decided - w.kept;

  return (
    <section aria-label="Last week's rule to watch" className="card-surface flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="flex items-start gap-2 text-sm">
          <Eye aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>
            <span className="text-muted-foreground">Last week you chose to watch </span>
            <span className="font-medium">{w.rule.text}</span>
            <span className="text-muted-foreground"> ({w.rule.model})</span>
          </span>
        </p>
        {v.prevHref ? (
          <Link
            href={v.prevHref as Route}
            className="type-label rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            Last week
          </Link>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {w.decided > 0 ? (
          <>
            <RuleMarks marks={w.marks} />
            {missedCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 tabular-nums text-foreground">
                <AlertTriangle aria-hidden strokeWidth={1.75} className="size-3.5 shrink-0 text-ochre" />
                kept {w.kept} of {w.decided} · {missedCount} missed
              </span>
            ) : (
              <span className="tabular-nums text-foreground">
                kept {w.kept} of {w.decided}
              </span>
            )}
            {missedCount > 0 && w.missedTrades.length === 1 ? (
              <Link
                href={w.missedTrades[0]!.href as Route}
                title={w.missedTrades[0]!.title}
                className={cn(linkCls, "max-sm:inline-flex max-sm:min-h-10 max-sm:items-center")}
              >
                Inspect miss
              </Link>
            ) : missedCount > 0 && w.missedTrades.length > 1 ? (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span className="type-label text-muted-foreground">Inspect misses:</span>
                <ul aria-label="Missed trades for watched rule" className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
                  {w.missedTrades.map((m) => (
                    <li key={m.id}>
                      <Link
                        href={m.href as Route}
                        title={m.title}
                        className={cn(linkCls, "max-sm:inline-flex max-sm:min-h-10 max-sm:items-center")}
                      >
                        {missLinkLabel(m.title)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        ) : v.figures.trades === 0 ? (
          <span className="text-muted-foreground">No trades this week</span>
        ) : (
          <span className="text-muted-foreground">No graded trades on {w.rule.model} this week</span>
        )}
      </div>
    </section>
  );
}

/**
 * The weekly review (audit P1-2 & #172 focused behavioural review): the week as a picture and
 * concrete spotlight trades on the left, your Keep / Stop / Try and one rule to watch on the right.
 * Shared by the lab and the app.
 */
export function WeekReview({ review: v, onSave }: { review: RepWeekReview; onSave?: SaveReview }) {
  const [savedWeekKey, setSavedWeekKey] = useState<string | null>(null);
  const hasSaved = v.saved !== null || savedWeekKey === `${v.monday}:${v.sampleNote ?? ""}`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* One title style on every page; the week sits in the context line and the chips below. */}
        <PageTitle title="Weekly review" icon={<CalendarCheck />} context={`${v.rangeLabel} · Active live accounts${v.sampleNote ? ` · ${v.sampleNote}` : ""}`} />
        <div className="flex items-center gap-3">
          <PageToolbar>
            <PrivacyToggle />
          </PageToolbar>
          {/* On a narrow screen the form sits below the week: one way straight to it (F7). */}
          <a
            href="#review-yours"
            onClick={() => requestAnimationFrame(() => document.querySelector<HTMLElement>("#review-yours-form input, #review-yours-edit")?.focus())}
            className={cn(linkCls, "xl:hidden")}
          >
            {hasSaved ? "View your review" : "Write your review"}
          </a>
        </div>
      </div>
      <WeekPicker v={v} />
      <LastWatch v={v} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]">
        <div className="flex flex-col gap-6">
          <TheWeek v={v} />
          <TradesToLookAt v={v} />
          {v.results ? <Results results={v.results} /> : null}
          {v.figures.trades ? <RulesMissed v={v} /> : null}
          <BreaksAndMistakes v={v} />
          {v.insights.length ? <InsightsSection insights={v.insights} /> : null}
        </div>
        <YourReview
          key={v.monday + (v.saved ? "s" : "n")}
          v={v}
          onSave={onSave}
          onSavedChange={(isSaved) => {
            if (isSaved) setSavedWeekKey(`${v.monday}:${v.sampleNote ?? ""}`);
          }}
        />
      </div>
    </div>
  );
}
