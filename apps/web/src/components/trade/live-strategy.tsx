"use client";

import type { Route } from "next";
import Link from "next/link";
import { checkExcursionFills } from "@chartemis/core";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { AutoFailFlag } from "@/components/flags";
import { StarRating } from "@/components/star-rating";
import { TagChip } from "@/components/tag-chip";
import type { ViewRule } from "@/lib/grading/view";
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

function RuleRow({ rule }: { rule: ViewRule }) {
  const missed = rule.result === "missed";
  return (
    <li className="flex flex-col gap-1 border-t border-border py-2">
      <div className="flex min-h-6 items-center justify-between gap-3">
        <span className={cn("type-body", !missed && "text-muted-foreground")}>{rule.text}</span>
        <span className="flex shrink-0 items-center gap-2">
          <span className={cn("type-label", missed ? "font-semibold text-foreground" : rule.result === "met" ? "text-laurel" : "text-muted-foreground")}>{RESULT_TEXT[rule.result]}</span>
          {missed && rule.kind === "hard" ? <AutoFailFlag /> : null}
        </span>
      </div>
      {rule.reason ? <p className="type-label text-muted-foreground">{rule.reason}</p> : null}
    </li>
  );
}

const gradedOn = (iso: string, timeZone: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone }).format(new Date(iso));

/**
 * The Strategy tab on a real trade (4C-ii, design-direction §2.4): the grade as it was saved, read
 * from its snapshot only (CLAUDE.md non-negotiable 3), so later model edits never change it. Built
 * like the approved lab tab: the verdict and stars, each graded section's rules with their reasons,
 * then the hard rules.
 */
export function LiveStrategyTab({ trade, gradeHref, modelHref }: { trade: LiveTrade; gradeHref: string; modelHref: string | null }) {
  const grade = trade.grade;
  // A text link: the header holds the Grade button, the page's one primary action (V1.1 P0-3). An
  // archived account's trade can't be graded (save_review refuses it), so it says so instead.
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
          {trade.rStatus === "ok" ? "Grade it against your model's rules, with a reason for each hard rule you missed." : "Set its stop when you grade it: without one it has no R, so no result."}
        </p>
        {action("Grade")}
      </section>
    );
  }
  const view = grade.view;
  return (
    <div className="flex flex-col gap-5">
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
          <p role="status" className="type-label flex items-center gap-2 rounded-md bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-3 py-2 text-foreground">
            <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" />
            New closes joined this trade after it was graded.
          </p>
        ) : null}
        {view ? (
          <StarRating
            grades={view.grades}
            passMark={view.passMark}
            sectionCount={view.sectionCount}
            variant="detailed"
            automaticFail={view.automaticFail}
            discretionary={view.discretionary}
            overRiskCap={view.overRiskCap}
            dataFlag={gradeDataFlag(trade)}
            stored={view.stored}
          />
        ) : (
          <p className="type-body text-muted-foreground">Discretionary, with no model: no rules to grade against.</p>
        )}
      </section>

      {view?.sections.length ? (
        <section aria-labelledby="trade-sections" className="card-surface flex flex-col gap-1 p-5">
          <h3 id="trade-sections" className="type-card-title">
            Rules by section
          </h3>
          <p className="type-label text-muted-foreground">Hard rules are listed below. A section that failed is open.</p>
          {view.sections.map((s) => {
            const failed = s.rules.some((r) => r.result === "missed");
            const rules = s.rules.filter((r) => r.kind !== "hard");
            return (
              <details key={s.id} open={failed} className="group border-t border-border py-2">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="type-body font-medium">
                    {s.numeral ? `${s.numeral} · ` : ""}
                    {s.title}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className={cn("type-label", failed ? "font-semibold text-foreground" : "text-muted-foreground")}>{failed ? "Failed" : "Passed"}</span>
                    <ChevronDown aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <ul className="mt-1 flex flex-col">
                  {rules.map((r) => (
                    <RuleRow key={r.id} rule={r} />
                  ))}
                  {rules.length === 0 ? <li className="type-label border-t border-border py-2 text-muted-foreground">Only hard rules: see below.</li> : null}
                </ul>
              </details>
            );
          })}
        </section>
      ) : null}

      {view && view.hardRules.length ? (
        <section aria-labelledby="trade-hard-rules" className="card-surface flex flex-col gap-2 p-5">
          <div className="flex flex-col gap-1">
            <h3 id="trade-hard-rules" className="type-card-title">
              Hard rules
            </h3>
            <p className="type-label text-muted-foreground">A missed hard rule is an automatic fail: a rule break whatever the score.</p>
          </div>
          <ul className="flex flex-col">
            {view.hardRules.map((r) => (
              <RuleRow key={r.id} rule={r} />
            ))}
          </ul>
        </section>
      ) : null}

      {grade.tags.length || grade.emotion ? (
        <section aria-labelledby="trade-tags" className="card-surface flex flex-col gap-3 p-5">
          <h3 id="trade-tags" className="type-card-title">
            Tags
          </h3>
          <div className="flex flex-wrap gap-2">
            {grade.tags.map((t) => (
              <TagChip key={t.id} category={t.category} value={t.value} description={t.description ?? undefined} />
            ))}
          </div>
          {grade.emotion ? <p className="type-label text-muted-foreground">Emotion: {grade.emotion}</p> : null}
        </section>
      ) : null}

      {modelHref ? (
        <Link
          href={modelHref as Route}
          className="type-body self-start rounded-sm px-1 text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          View model
        </Link>
      ) : null}
    </div>
  );
}
