"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { checkExcursionFills, keptRules, letterGrade, processOutcome, tradeResult } from "@chartemis/core";
import { AlertTriangle, ChevronDown, Lock } from "lucide-react";
import { AutoFailFlag } from "@/components/flags";
import { ExecutionStarsDisplay, GradeMark, OutcomeChip } from "@/components/grade-mark";
import { TagChip } from "@/components/tag-chip";
import { verdictLabel } from "@/lib/grading/labels";
import type { GradeView, ViewRule } from "@/lib/grading/view";
import type { LiveTrade } from "@/lib/trades/trade-page";
import { cn } from "@/lib/utils";

/** Q80: an unresolved No stop or Data quality flag withholds the A+ laurel (the stars stand). */
export function gradeDataFlag(trade: LiveTrade): boolean {
  if (trade.rStatus !== "ok" || trade.r === null) return true;
  if (trade.mae === null || trade.mfe === null) return false;
  const entries = trade.fills.filter((f) => f.opening).map((f) => f.price);
  const exits = trade.fills.filter((f) => !f.opening).map((f) => f.price);
  if (!entries.length || !exits.length) return false;
  return !checkExcursionFills({ direction: trade.direction, entries, exits, mae: trade.mae, mfe: trade.mfe }).ok;
}

const RESULT_TEXT = { met: "Met", missed: "Missed", na: "N/A", undecided: "Not checked" } as const;

export const gradedOn = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(iso));

export interface GradeSummaryMeta {
  readonly letter: ReturnType<typeof letterGrade>;
  readonly scoreText: string;
  readonly shortScore: string;
  readonly verdict: "ok" | "rule-break" | "discretionary";
  readonly aPlus: boolean;
  readonly open: boolean;
  readonly firstMissed: { readonly text: string; readonly reason: string | null } | null;
}

export function summarizeGrade(view: GradeView, dataFlag: boolean): GradeSummaryMeta {
  const stored = view.stored;
  if (stored.basis === "rules") {
    const aPlus = stored.aPlus && !dataFlag;
    const letter = letterGrade({
      verdict: stored.verdict,
      aPlus,
      passed: stored.passed,
      total: stored.total,
      passMark: view.passMark,
      hardMiss: view.automaticFail,
      overRiskCap: view.overRiskCap,
    });
    const missedRule =
      view.hardRules.find((r) => r.result === "missed") ??
      view.sections.flatMap((s) => s.rules).find((r) => r.result === "missed") ??
      null;
    return {
      letter,
      scoreText: `${stored.passed} of ${stored.total} rules followed`,
      shortScore: `${stored.passed}/${stored.total}`,
      verdict: stored.verdict,
      aPlus,
      open: Boolean(stored.open),
      firstMissed: missedRule ? { text: missedRule.text, reason: missedRule.reason } : null,
    };
  }
  const { passed, total } = stored;
  const verdict = stored.verdict;
  const aPlus = stored.aPlus && !dataFlag;
  const letter = letterGrade({
    verdict,
    aPlus,
    passed: stored.passed,
    total: stored.total,
    passMark: view.passMark,
    hardMiss: view.automaticFail,
    overRiskCap: view.overRiskCap,
  });
  const missedRule =
    view.hardRules.find((r) => r.result === "missed") ??
    view.sections.flatMap((s) => s.rules).find((r) => r.result === "missed") ??
    null;
  const unit = total === 1 ? "section" : "sections";
  return {
    letter,
    scoreText: `${passed}/${total} ${unit}`,
    shortScore: `${passed}/${total}`,
    verdict,
    aPlus,
    open: Boolean(stored.open),
    firstMissed: missedRule ? { text: missedRule.text, reason: missedRule.reason } : null,
  };
}

function VerdictBadge({ view }: { view: GradeView }) {
  const { automaticFail, overRiskCap, stored } = view;
  const { verdict } = stored;
  if (verdict === "rule-break") {
    const why = automaticFail ? "Rule break · Auto fail" : overRiskCap ? "Rule break · Over risk cap" : "Rule break";
    return <span className="type-label rounded-sm bg-crimson/15 px-2 py-0.5 font-medium text-crimson">{why}</span>;
  }
  if (verdict === "discretionary") {
    return <span className="type-label rounded-sm bg-raised px-2 py-0.5 font-medium text-muted-foreground">Discretionary</span>;
  }
  const label = verdictLabel(stored.open ? "open" : verdict, stored);
  return (
    <span className={cn("type-label rounded-sm bg-raised px-2 py-0.5 font-medium", label === "All rules kept" ? "text-laurel" : "text-muted-foreground")}>
      {label}
    </span>
  );
}

function HardBadge({ missed }: { missed: boolean }) {
  if (missed) return <AutoFailFlag />;
  return (
    <span className="type-micro inline-flex items-center gap-1 rounded-sm bg-raised px-1.5 py-0.5 font-medium text-muted-foreground">
      <Lock aria-hidden strokeWidth={1.75} className="size-2.5" />
      Hard
    </span>
  );
}

function UnifiedRuleRow({ rule }: { rule: ViewRule }) {
  const missed = rule.result === "missed";
  return (
    <li className="flex flex-col gap-1 border-t border-border py-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <span className={cn("type-body flex flex-wrap items-center gap-2", !missed && "text-muted-foreground")}>
          <span>{rule.text}</span>
          {rule.kind === "hard" ? <HardBadge missed={missed} /> : null}
        </span>
        <span
          className={cn(
            "type-label shrink-0",
            missed ? "font-semibold text-crimson" : rule.result === "met" ? "text-laurel" : "text-muted-foreground",
          )}
        >
          {RESULT_TEXT[rule.result]}
        </span>
      </div>
      {rule.reason ? <p className="type-label text-muted-foreground">{rule.reason}</p> : null}
    </li>
  );
}

/**
 * Collapsible rule sections containing ALL rules (check + hard with inline Hard badges), with
 * failed sections open by default and passed sections folded (Challenge C4 / P1-4).
 */
export function RuleSections({ view }: { view: GradeView }) {
  const seen = new Set(view.sections.flatMap((s) => s.rules.map((r) => r.id)));
  const orphanHard = view.hardRules.filter((r) => !seen.has(r.id));
  const groups = [
    ...view.sections.map((s) => ({ id: s.id, title: s.numeral ? `${s.numeral} · ${s.title}` : s.title, rules: s.rules })),
    ...(orphanHard.length ? [{ id: "other-hard-rules", title: "Hard rules", rules: orphanHard }] : []),
  ];
  if (!groups.length) return null;
  return (
    <div className="flex flex-col">
      {groups.map((group) => {
        const failed = group.rules.some((r) => r.result === "missed");
        const hardMiss = group.rules.some((r) => r.kind === "hard" && r.result === "missed");
        const decided = group.rules.filter((r) => r.result === "met" || r.result === "missed");
        const met = decided.filter((r) => r.result === "met").length;
        return (
          <details key={group.id} open={failed} className="group border-t border-border py-2.5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="type-body font-medium">{group.title}</span>
              <span className="flex shrink-0 items-center gap-2">
                {hardMiss ? <AutoFailFlag /> : null}
                {decided.length > 0 ? (
                  <span className="type-label tabular-nums text-muted-foreground">
                    {met}/{decided.length}
                  </span>
                ) : null}
                <span className={cn("type-label", failed ? "font-semibold text-foreground" : "text-muted-foreground")}>
                  {failed ? "Failed" : "Passed"}
                </span>
                <ChevronDown aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </span>
            </summary>
            <ul className="mt-1.5 flex flex-col">
              {group.rules.map((r) => (
                <UnifiedRuleRow key={r.id} rule={r} />
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
}

/**
 * Single unified Grade card for `/trades/[id]` Strategy tab (Challenge C4 / P1-4): merges the
 * previous 3 duplicated cards (Grade stars, Rules by section, Hard rules) into one card with
 * collapsible sections and inline Hard badges (failed sections open by default).
 */
export function GradeSummaryCard({ trade, gradeHref, executionStars }: { trade: LiveTrade; gradeHref: string; executionStars?: number | null }) {
  const grade = trade.grade;
  const action = (label: string) =>
    trade.accountActive ? (
      <Link href={gradeHref as Route} className="type-label rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {label}
      </Link>
    ) : (
      <span className="type-label text-muted-foreground">Account archived · restore it to grade</span>
    );

  if (!grade) {
    return (
      <section aria-labelledby="trade-rubric" className="card-surface flex flex-col items-start gap-3 p-5">
        <h2 id="trade-rubric" className="type-card-title">
          Not graded yet
        </h2>
        <p className="type-body text-muted-foreground">
          {trade.rStatus === "ok"
            ? "Grade it against your model's rules, with a reason for each hard rule you missed."
            : "Set its stop when you grade it: without one it has no R, so no result."}
        </p>
        {action("Grade")}
      </section>
    );
  }

  const view = grade.view;
  const meta = view ? summarizeGrade(view, gradeDataFlag(trade)) : null;
  const outcome =
    meta && !meta.open && meta.verdict !== "discretionary" ? processOutcome(keptRules(meta.letter), tradeResult(trade.r, trade.breakevenR)) : null;

  return (
    <section aria-labelledby="trade-rubric" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">
            {view ? view.modelName : "No model"}
            {grade.verdict === "discretionary" ? " · Discretionary" : ""} · graded {gradedOn(grade.gradedAt, trade.timeZone)}
          </p>
          <h2 id="trade-rubric" className="type-card-title">
            Grade
          </h2>
        </div>
        {action("Grade again")}
      </div>

      {grade.changedSince ? (
        <p role="status" className="type-label chip-warn flex items-center gap-2 rounded-md px-3 py-2">
          <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
          This trade changed after it was graded (a corrected stop, new closes or an edit). The grade keeps the R it was graded on until you grade again.
        </p>
      ) : null}

      {view && meta ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-wrap items-start gap-6">
              <div className="flex flex-col gap-1">
                <span className="type-micro text-muted-foreground">Rules kept</span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="type-card-title tabular-nums">{meta.scoreText}</span>
                  {meta.open ? null : (
                    <GradeMark
                      letter={meta.letter}
                      discretionary={meta.verdict === "discretionary"}
                      detail={view.automaticFail ? "hard rule missed" : undefined}
                      size="lg"
                    />
                  )}
                </div>
              </div>
              {executionStars !== undefined ? (
                <div className="flex flex-col gap-1">
                  <span className="type-micro text-muted-foreground">Execution</span>
                  {typeof executionStars === "number" ? (
                    <ExecutionStarsDisplay stars={executionStars} size="md" showLabel />
                  ) : (
                    <span className="type-label text-muted-foreground">Not rated</span>
                  )}
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Rules vs results (12 Dec 2026): the result read beside the rules kept, never blended in. */}
              {outcome ? <OutcomeChip outcome={outcome} /> : null}
              <VerdictBadge view={view} />
            </div>
          </div>
          <RuleSections view={view} />
        </>
      ) : (
        <p className="type-body text-muted-foreground">Discretionary, with no model: no rules to grade against.</p>
      )}
    </section>
  );
}

/**
 * Slim 1-row expandable Grade summary bar for `/notebook/trade/[id]` (Challenge C4 / P1-4): sits
 * above the TipTap note editor so writing starts above the fold, expanding inline to show all
 * rules and tags without leaving Notebook.
 */
export function GradeSummaryBar({ trade, gradeHref, modelHref }: { trade: LiveTrade; gradeHref: string; modelHref: string | null }) {
  const grade = trade.grade;
  if (!grade) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-raised/50 px-3.5 py-2.5">
        <span className="type-label text-muted-foreground">Not graded yet</span>
        {trade.accountActive ? (
          <Link href={gradeHref as Route} className="type-label rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Grade
          </Link>
        ) : (
          <span className="type-label text-muted-foreground">Account archived</span>
        )}
      </div>
    );
  }

  const view = grade.view;
  const meta = view ? summarizeGrade(view, gradeDataFlag(trade)) : null;
  const preview = meta?.firstMissed ? meta.firstMissed.reason || meta.firstMissed.text : null;

  return (
    <details className="group rounded-lg border border-border bg-raised/50 px-3.5 py-2.5">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2.5 gap-y-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {view && meta ? (
          <>
            {meta.open ? null : (
              <GradeMark
                letter={meta.letter}
                discretionary={meta.verdict === "discretionary"}
                detail={view.automaticFail ? "hard rule missed" : undefined}
                size="sm"
              />
            )}
            <span className="type-label font-medium tabular-nums text-foreground">{meta.shortScore}</span>
            {meta.verdict === "rule-break" ? <span className="type-label font-medium text-crimson">Rule break</span> : null}
            <span className="type-label text-muted-foreground">· {view.modelName}</span>
            {preview ? <span className="type-label min-w-0 flex-1 truncate text-muted-foreground">· {preview}</span> : null}
          </>
        ) : (
          <span className="type-label text-muted-foreground">Discretionary · No model</span>
        )}
        <span className="type-label ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-muted-foreground group-hover:text-foreground">
          <span className="group-open:hidden">Show rules</span>
          <span className="hidden group-open:inline">Hide rules</span>
          <ChevronDown aria-hidden strokeWidth={1.5} className="size-3.5 transition-transform group-open:rotate-180" />
        </span>
      </summary>
      <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
        {grade.changedSince ? (
          <p role="status" className="type-label chip-warn flex items-center gap-2 rounded-md px-3 py-2">
            <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
            This trade changed after it was graded (a corrected stop, new closes or an edit). The grade keeps the R it was graded on until you grade again.
          </p>
        ) : null}
        {view ? <RuleSections view={view} /> : <p className="type-body text-muted-foreground">Discretionary, with no model: no rules to grade against.</p>}
        {grade.tags.length || grade.emotion ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-2.5">
            {grade.tags.map((t) => (
              <TagChip key={t.id} category={t.category} value={t.value} model={view?.modelName} description={t.description ?? undefined} />
            ))}
            {grade.emotion ? <span className="type-label text-muted-foreground">Emotion: {grade.emotion}</span> : null}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-4 border-t border-border pt-2">
          {trade.accountActive ? (
            <Link href={gradeHref as Route} className="type-label rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Grade again
            </Link>
          ) : (
            <span className="type-label text-muted-foreground">Account archived · restore it to grade</span>
          )}
          {modelHref ? (
            <Link href={modelHref as Route} className="type-label rounded-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              View model
            </Link>
          ) : null}
          <span className="type-label ml-auto text-muted-foreground">Graded {gradedOn(grade.gradedAt, trade.timeZone)}</span>
        </div>
      </div>
    </details>
  );
}
