"use client";

import { ArrowLeft, ArrowRight, Eye, Pencil } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLeaveGuard } from "@/components/editing/editing";
import { RuleBreakBadge } from "@/components/flags";
import { EdgeScanSection } from "@/components/reports/recap-view";
import { SignedRText, signedR } from "@/components/reports/stat-parts";
import { isSmallSample } from "@/components/sample-size";
import { TagChip } from "@/components/tag-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { isEmptyDraft, REVIEW_FIELDS, REVIEW_LINE_MAX, reviewProblems, type RepWeekReview, type ReviewDraft, type SavedReview } from "@/lib/review/week";

/** Saving a review: the app's server action; the lab passes none and keeps the draft in the page. */
export type SaveReview = (monday: string, rev: number, draft: ReviewDraft) => Promise<{ ok: true; saved: SavedReview } | { ok: false; message: string }>;

const draftOf = (v: RepWeekReview): ReviewDraft =>
  v.saved
    ? { keep: v.saved.keep, stop: v.saved.stop, try: v.saved.try, watchRuleId: v.saved.watchRuleId }
    : // Not reviewed yet: the suggested rule is picked for you; saving is still yours to do.
      { keep: "", stop: "", try: "", watchRuleId: v.suggestion?.ruleId ?? null };

function WeekFigure({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="type-card-title tabular-nums">
        {children}
        {note ? <span className="type-label ml-1 font-normal text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

/** The week as it happened: figures from the stored grades and the journal, read only. */
function TheWeek({ v }: { v: RepWeekReview }) {
  const f = v.figures;
  const quiet = f.trades === 0;
  return (
    <section aria-labelledby="review-week" className="card-surface flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="review-week" className="type-card-title">
            The week
          </h2>
          <p className="type-label text-muted-foreground">
            {quiet ? "No trades this week." : `${f.trades} ${f.trades === 1 ? "trade" : "trades"} · net R after costs`}
          </p>
        </div>
        {!quiet && f.net ? (
          <div className="flex flex-col items-end gap-1">
            <p className="type-label text-muted-foreground">Net</p>
            <SignedRText value={f.net.r} className="type-kpi-hero" />
          </div>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
        <WeekFigure label="Days journaled">
          {f.journaled} of 5
        </WeekFigure>
        <WeekFigure label="Disciplined days" note="journaled, every rule kept">
          {f.disciplined} of 5
        </WeekFigure>
        <WeekFigure label="Discipline streak" note={`at Friday · best ${f.streak.best}`}>
          {f.streak.current}
        </WeekFigure>
        {quiet ? null : (
          <>
            <WeekFigure label="Discipline score" note={`of ${f.discipline.graded} graded`}>
              {f.discipline.score === null ? "—" : Math.round(f.discipline.score)}
            </WeekFigure>
            <WeekFigure label="Rule breaks">{f.ruleBreaks}</WeekFigure>
            <WeekFigure label="Trades">{f.trades}</WeekFigure>
          </>
        )}
      </dl>
      {v.recapHref ? (
        <Link href={v.recapHref as Route} className="type-label inline-flex items-center gap-1 self-start rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Open the weekly recap <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
        </Link>
      ) : null}
    </section>
  );
}

/** Rule breaks, recurring mistakes and the costliest mistake, as the recap names them. */
function BreaksAndMistakes({ v }: { v: RepWeekReview }) {
  const chip = (value: string) => <TagChip category="mistakes" value={value} description={v.mistakeDescriptions[value]} />;
  const fix = v.fixFirst?.kind === "cost" ? v.fixFirst : null;
  if (!v.ruleBreaks.length && !v.recurringMistakes.length && !fix) return null;
  return (
    <section aria-labelledby="review-breaks" className="card-surface flex flex-col gap-4 p-5">
      <h2 id="review-breaks" className="type-card-title">
        Rule breaks and mistakes
      </h2>
      {v.ruleBreaks.length ? (
        <ul className="flex flex-col gap-2">
          {v.ruleBreaks.map((t) => (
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
      ) : (
        <p className="type-label text-muted-foreground">No rule breaks.</p>
      )}
      {v.recurringMistakes.length ? (
        <div className="flex flex-col gap-1.5">
          <p className="type-label text-muted-foreground">Recurring mistakes</p>
          <ul className="flex flex-wrap gap-2">
            {v.recurringMistakes.map((m) => (
              <li key={m.value} className="inline-flex items-center gap-1.5">
                {chip(m.value)}
                <span className="type-label text-muted-foreground">× {m.trades}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {fix ? (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="type-label text-muted-foreground">Costliest mistake</span>
          {chip(fix.value)}
          <span className={cn("tabular-nums font-medium", isSmallSample(fix.trades) ? "text-muted-foreground" : "text-terracotta")}>{signedR(fix.costR)}</span>
          <span className="type-label text-muted-foreground">over {fix.trades} {fix.trades === 1 ? "trade" : "trades"}</span>
        </p>
      ) : null}
    </section>
  );
}

/** Your answer: Keep, Stop, Try and one rule to watch next week. Saving is explicit; a saved review reads as text until Edit. */
function YourReview({ v, onSave }: { v: RepWeekReview; onSave?: SaveReview }) {
  const base = useId();
  const [saved, setSaved] = useState<SavedReview | null>(v.saved);
  const [editing, setEditing] = useState(!v.saved);
  const [draft, setDraft] = useState<ReviewDraft>(() => draftOf(v));
  const [touched, setTouched] = useState<Partial<Record<string, boolean>>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const firstField = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const ruleIds = useMemo(() => new Set(v.rules.map((r) => r.id)), [v.rules]);
  const problems = reviewProblems(draft, ruleIds);
  const hasProblem = Object.keys(problems).length > 0;
  const models = useMemo(() => [...new Set(v.rules.map((r) => r.model))], [v.rules]);
  const fieldRefs = useRef<(HTMLTextAreaElement | null)[]>([]);
  const start = saved ? draftOf({ ...v, saved }) : draftOf(v);
  const dirty = editing && (draft.keep !== start.keep || draft.stop !== start.stop || draft.try !== start.try || draft.watchRuleId !== start.watchRuleId);
  // Leaving with an unsaved review asks first, as Today's plan does; the "Write your review" jump never asks.
  useLeaveGuard(dirty, { message: "Your review isn't saved. Leave without saving?", allow: (href) => href.startsWith("#") });
  // "Review saved." is announced once, then cleared.
  useEffect(() => {
    if (status !== "Review saved.") return;
    const t = setTimeout(() => setStatus(null), 4000);
    return () => clearTimeout(t);
  }, [status]);
  const watched = v.rules.find((r) => r.id === (editing ? draft.watchRuleId : saved?.watchRuleId)) ?? null;

  async function save() {
    setTouched({ keep: true, stop: true, try: true, watch: true });
    if (hasProblem || busy) return;
    if (isEmptyDraft(draft)) {
      setStatus("⚠ Write a line or pick a rule to save the review.");
      firstField.current?.focus();
      return;
    }
    const clean = { keep: draft.keep.trim(), stop: draft.stop.trim(), try: draft.try.trim(), watchRuleId: draft.watchRuleId };
    setBusy(true);
    const res = onSave ? await onSave(v.monday, saved?.rev ?? 0, clean) : { ok: true as const, saved: { ...clean, savedLabel: "just now (lab: nothing is stored)", rev: (saved?.rev ?? 0) + 1 } };
    setBusy(false);
    if (!res.ok) {
      setStatus(`⚠ ${res.message}`);
      return;
    }
    setSaved(res.saved);
    setDraft(clean);
    setEditing(false);
    setStatus("Review saved.");
    // Focus follows the page: the Edit button that replaces the form.
    requestAnimationFrame(() => editButton.current?.focus());
  }

  return (
    <section aria-labelledby="review-yours" className="card-surface flex flex-col gap-5 p-5 xl:sticky xl:top-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="review-yours" className="type-card-title">
          Your review
        </h2>
        {saved && !editing ? <p className="type-label text-muted-foreground">Saved {saved.savedLabel}</p> : null}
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
            return (
              <label key={f.id} className="flex flex-col gap-1.5">
                <span className="type-label font-medium text-foreground">{f.label}</span>
                <Textarea
                  ref={(el) => {
                    fieldRefs.current[i] = el;
                    if (i === 0) firstField.current = el;
                  }}
                  value={draft[f.id]}
                  rows={2}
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
                  placeholder={f.hint}
                  className="min-h-[60px] resize-none [field-sizing:content]"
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
              </label>
            );
          })}

          <div className="flex flex-col gap-1.5 border-t border-border pt-4">
            <label htmlFor={`${base}-watch`} className="type-label font-medium text-foreground">
              One rule to watch next week
            </label>
            <select
              id={`${base}-watch`}
              value={draft.watchRuleId ?? ""}
              onChange={(e) => setDraft((d) => ({ ...d, watchRuleId: e.target.value || null }))}
              aria-describedby={`${base}-watch-note`}
              className="type-body h-9 w-full rounded-md border border-input bg-surface px-2 text-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="">No rule</option>
              {models.map((m) => (
                <optgroup key={m} label={m}>
                  {v.rules
                    .filter((r) => r.model === m)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.text}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <p id={`${base}-watch-note`} className="type-label text-muted-foreground">
              {v.suggestion ? (
                <>
                  Suggested: <span className="text-foreground">{v.suggestion.text}</span> ({v.suggestion.model}). {v.suggestion.reason}
                  {draft.watchRuleId !== v.suggestion.ruleId ? (
                    <>
                      {" "}
                      <button
                        type="button"
                        className="rounded-sm text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => setDraft((d) => ({ ...d, watchRuleId: v.suggestion!.ruleId }))}
                      >
                        Use it
                      </button>
                    </>
                  ) : null}
                </>
              ) : v.graded ? (
                "You kept every rule you graded this week."
              ) : (
                "No graded trades this week, so nothing is suggested."
              )}{" "}
              Next week&apos;s Today card shows it, with how often you keep it.
            </p>
          </div>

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
            {REVIEW_FIELDS.map((f) => (
              <div key={f.id} className="flex flex-col gap-0.5">
                <dt className="type-label text-muted-foreground">{f.label}</dt>
                <dd className={cn("type-body", !saved[f.id] && "text-muted-foreground")}>{saved[f.id] || "Nothing written"}</dd>
              </div>
            ))}
            <div className="flex flex-col gap-0.5 border-t border-border pt-3">
              <dt className="type-label text-muted-foreground">Rule to watch next week</dt>
              <dd className="type-body flex items-start gap-1.5">
                {watched ? (
                  <>
                    <Eye aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span>
                      {watched.text} <span className="text-muted-foreground">({watched.model})</span>
                    </span>
                  </>
                ) : (
                  <span className="text-muted-foreground">No rule</span>
                )}
              </dd>
            </div>
          </dl>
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
      <p role="status" className={cn("type-label", status?.startsWith("⚠") ? "text-warn" : "text-muted-foreground")}>
        {status}
      </p>
    </section>
  );
}

/**
 * The weekly review (audit P1-2): the week on the left, your Keep / Stop / Try and one rule to
 * watch on the right. Shared by the lab and the app.
 */
export function WeekReview({ review: v, onSave }: { review: RepWeekReview; onSave?: SaveReview }) {
  const nav = "type-label inline-flex items-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="type-page-title">Weekly review · {v.label}</h1>
          <p className="type-label text-muted-foreground">{v.rangeLabel} · Monday to Friday</p>
        </div>
        <nav aria-label="Other weeks" className="flex items-center gap-4">
          {/* On a narrow screen the form sits below the week: one way straight to it. */}
          <a
            href="#review-yours"
            onClick={() => requestAnimationFrame(() => document.querySelector<HTMLElement>("#review-yours-form textarea, #review-yours-edit")?.focus())}
            className={cn(nav, "text-foreground underline underline-offset-4 xl:hidden")}>
            Write your review
          </a>
          {v.prevHref ? (
            <Link href={v.prevHref as Route} className={cn(nav, "text-muted-foreground hover:text-foreground")}>
              <ArrowLeft aria-hidden strokeWidth={1.5} className="size-3.5" /> Previous week
            </Link>
          ) : null}
          {v.nextHref ? (
            <Link href={v.nextHref as Route} className={cn(nav, "text-muted-foreground hover:text-foreground")}>
              Next week <ArrowRight aria-hidden strokeWidth={1.5} className="size-3.5" />
            </Link>
          ) : null}
        </nav>
      </div>
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        <div className="flex flex-col gap-6">
          <TheWeek v={v} />
          {v.figures.trades ? (
            <EdgeScanSection compact id="review-missed" title="Rules you missed" scan={{ graded: v.graded, rows: v.missedRules }} />
          ) : null}
          <BreaksAndMistakes v={v} />
        </div>
        <YourReview key={v.monday} v={v} onSave={onSave} />
      </div>
    </div>
  );
}

/** "Review your week" in a recap's header and on the Today banner. */
export function ReviewWeekLink({ href, className }: { href: string; className?: string }) {
  return (
    <Link href={href as Route} className={cn(buttonVariants({ variant: "outline" }), className)}>
      Review this week
    </Link>
  );
}
