"use client";

import { Ban, Check, CheckCircle2, Eye, FlaskConical, NotebookPen, Pencil, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { useLeaveGuard } from "@/components/editing/editing";
import { RuleBreakBadge } from "@/components/flags";
import { InfoTip } from "@/components/info-tip";
import { RuleMarks } from "@/components/review/rule-marks";
import { SignedRText, signedR } from "@/components/reports/stat-parts";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import { TagChip } from "@/components/tag-chip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CALENDAR_SCALE_FLOOR_R, calendarTint } from "@/lib/calendar-tint";
import { cn } from "@/lib/utils";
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
  type SavedReview,
} from "@/lib/review/week";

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

/** Monday to Friday as tiles, tinted like the calendar (laurel or terracotta by size, breakeven dotted). */
function DayStrip({ days }: { days: readonly ReviewDayTile[] }) {
  const maxAbs = Math.max(CALENDAR_SCALE_FLOOR_R, ...days.map((d) => Math.abs(d.r ?? 0)));
  return (
    <ol aria-label="Monday to Friday" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      {days.map((d) => {
        const tinted = d.r !== null && (d.result === "win" || d.result === "loss");
        const colour = d.result === "win" ? "var(--color-laurel)" : "var(--color-terracotta)";
        const said = [
          `${d.weekday} ${d.dom}`,
          d.trades ? `${plural(d.trades, "trade")}${d.r !== null ? `, ${signedR(d.r)}` : ""}` : "no trades",
          d.journaled ? "journaled" : "not journaled",
          d.disciplined === true ? "Daily checks met" : d.disciplined === false ? "streak broken" : null,
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <li
            key={d.date}
            aria-label={said}
            className={cn(
              "flex min-h-[80px] flex-col justify-between gap-2 rounded-md p-2 sm:min-h-[92px] sm:p-3",
              d.result === "breakeven" ? "outline-1 -outline-offset-1 outline-dotted outline-muted-foreground/60" : !tinted ? "bg-raised/60" : "",
            )}
            style={tinted ? { backgroundColor: `color-mix(in srgb, ${colour} ${(calendarTint(d.r!, maxAbs) * 100).toFixed(1)}%, transparent)` } : undefined}
          >
            <div aria-hidden className="flex items-baseline justify-between gap-1">
              <span className="type-label font-medium text-foreground">{d.weekday}</span>
              <span className={cn("type-micro tabular-nums", tinted ? "text-foreground" : "text-muted-foreground")}>{d.dom}</span>
            </div>
            <div aria-hidden className="flex flex-col gap-0.5">
              <span className={cn("text-[13px] font-semibold tabular-nums sm:text-sm", d.r === null ? "text-muted-foreground" : "text-foreground")}>{d.r === null ? "—" : signedR(d.r)}</span>
              {/* Ink on a tinted day, as the calendar (4.5:1 up to the strongest tint). */}
              <span className={cn("type-micro", tinted ? "text-foreground" : "text-muted-foreground")}>{d.trades ? plural(d.trades, "trade") : "No trades"}</span>
            </div>
            <div aria-hidden className={cn("flex h-3.5 items-center gap-1.5", tinted ? "text-foreground" : "text-muted-foreground")}>
              {d.journaled ? <NotebookPen strokeWidth={1.5} className="size-3.5" /> : null}
              {/* On a tinted day the cross is ink: ochre on the strongest loss tint falls under 3:1 (ui-reviewer). */}
              {d.disciplined === true ? <Check strokeWidth={2} className="size-3.5 text-foreground" /> : d.disciplined === false ? <X strokeWidth={2.5} className={cn("size-3.5", tinted ? "text-foreground" : "text-ochre")} /> : null}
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
    <p className="type-micro flex items-center gap-3 text-muted-foreground">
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
      <dd className="flex items-baseline gap-1.5">
        <span className="type-figure">{value}</span>
        {note ? <span className="type-label text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  );
}

/** The week as a picture: net and its hunt line, the days, the streak. Read only, from stored grades and the journal. */
function TheWeek({ v }: { v: RepWeekReview }) {
  const f = v.figures;
  const quiet = f.trades === 0;
  return (
    <section aria-labelledby="review-week" className="card-surface flex flex-col gap-5 p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="flex flex-col gap-1">
          <h2 id="review-week" className="type-card-title">
            The week
          </h2>
          <p className="type-label text-muted-foreground">{quiet ? "No trades this week. Journaled days with no missed daily checks still count toward your streak." : `${plural(f.trades, "trade")} · net R after costs`}</p>
        </div>
        {!quiet && f.net ? (
          <div className="flex flex-col items-end gap-0.5">
            <p className="type-label text-muted-foreground">Net</p>
            <SignedRText value={f.net.r} className="type-kpi-hero" />
          </div>
        ) : null}
      </div>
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
      <dl className="grid grid-cols-2 gap-x-8 gap-y-4 border-t border-border pt-4 sm:grid-cols-4">
        <Stat label="Discipline streak" value={f.streak.current} note={`best ${f.streak.best}`} />
        <Stat label="Daily checks met" value={`${f.disciplined} of 5`} />
        <Stat label="Journaled days" value={`${f.journaled} of 5`} />
        {quiet ? null : <Stat label="Discipline score" value={f.discipline.score === null ? "—" : Math.round(f.discipline.score)} note={`of ${f.discipline.graded} graded`} />}
      </dl>
      {v.recapHref ? (
        <Link href={v.recapHref as Route} className="type-label self-start rounded-sm text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
          Open the weekly recap
        </Link>
      ) : null}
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

/** The rules missed this week as cost bars (rule cost in R), each with its marks per trade. */
function RulesMissed({ v }: { v: RepWeekReview }) {
  const how = `Rule cost = (average R when missed − average R when kept) × misses, over ${plural(v.graded, "graded trade")} this week, discretionary left out.`;
  // Never under a 2R scale, so a small miss draws a small bar (as the calendar's tint).
  const worst = Math.max(CALENDAR_SCALE_FLOOR_R, ...v.missedRules.map((r) => Math.abs(r.costR ?? 0)));
  const small = isSmallSample(v.graded);
  return (
    <section aria-labelledby="review-missed" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="review-missed" className="type-card-title">
          Rules you missed
        </h2>
        <InfoTip label="How rule cost is worked out" text={how} />
        {small ? <LowSamplePill text="Fewer than 10 graded trades: read the costs as a hint, not a verdict." /> : null}
      </div>
      {v.missedRules.length || v.missedNoCost.length ? <MarksKey /> : null}
      {!v.missedRules.length && !v.missedNoCost.length ? (
        <p className="type-label text-muted-foreground">{v.graded ? "You kept every rule on your graded trades." : "No graded trades this week."}</p>
      ) : null}
      {v.missedRules.length ? (
        <ul className="flex flex-col gap-4">
          {v.missedRules.map((row) => {
            const cost = row.costR ?? 0;
            return (
              <li key={row.id} className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-4">
                  <RuleName row={row} />
                  <span className={cn("shrink-0 text-sm font-semibold tabular-nums", small ? "text-muted-foreground" : "text-terracotta")}>{signedR(cost)}</span>
                </div>
                <div aria-hidden className="h-2 w-full rounded-full bg-raised">
                  <div className={cn("h-2 rounded-full", small ? "bg-terracotta/60" : "bg-terracotta")} style={{ width: `${Math.max(4, (Math.abs(cost) / worst) * 100)}%` }} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <RuleMarks marks={row.marks} />
                  <span className="type-micro text-muted-foreground">
                    missed {row.missed} of {row.applied}
                  </span>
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
            {v.missedNoCost.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <RuleName row={row} />
                <span className="flex items-center gap-2">
                  <RuleMarks marks={row.marks} />
                  <span className="type-micro text-muted-foreground">
                    missed {row.missed} of {row.applied}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

/** Rule breaks, recurring mistakes and the costliest mistake, as the recap names them. */
function BreaksAndMistakes({ v }: { v: RepWeekReview }) {
  const chip = (value: string) => <TagChip category="mistakes" value={value} description={v.mistakeDescriptions[value]} />;
  const fix = v.fixFirst?.kind === "cost" ? v.fixFirst : null;
  const noBaseline = v.fixFirst?.kind === "no-baseline";
  if (!v.ruleBreaks.length && !v.recurringMistakes.length && !fix && !noBaseline) return null;
  return (
    <section aria-labelledby="review-breaks" className="card-surface flex flex-col gap-4 p-5">
      <h2 id="review-breaks" className="type-card-title">
        Rule breaks and mistakes
      </h2>
      {v.ruleBreaks.length ? (
        <ul className="flex flex-col gap-3">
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
            <span>Actual net <SignedRText value={fix.costR + fix.cleanAvgR * fix.trades} muted={isSmallSample(fix.trades)} className="font-medium" /></span>
            <span>Difference vs clean <span className={cn("font-medium tabular-nums", isSmallSample(fix.trades) || isSmallSample(fix.cleanTrades) ? "text-muted-foreground" : "text-terracotta")}>{signedR(fix.costR)}</span></span>
          </div>
          <p className="type-label text-muted-foreground">Clean baseline · {signedR(fix.cleanAvgR)} per trade · {plural(fix.cleanTrades, "trade")}</p>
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

/** The rule picked for next week as a focus card: its reason, this week's marks, and "Choose another". */
function WatchPicker({ v, value, onChange }: { v: RepWeekReview; value: string | null; onChange: (id: string | null) => void }) {
  const base = useId();
  const [choosing, setChoosing] = useState(false);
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
  const isSuggestion = !!picked && v.suggestion?.ruleId === picked.id;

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
          <button type="button" aria-expanded={choosing} aria-controls={`${base}-list`} onClick={() => setChoosing((c) => !c)} className={linkCls}>
            {choosing ? "Done choosing" : picked ? "Choose another" : "Choose a rule"}
          </button>
          {v.suggestion && value !== v.suggestion.ruleId ? (
            <button type="button" onClick={() => onChange(v.suggestion!.ruleId)} className={linkCls}>
              Use the suggestion
            </button>
          ) : null}
        </div>
      </div>
      {choosing ? (
        <div id={`${base}-list`} role="radiogroup" aria-label="Rule to watch" className="flex max-h-72 flex-col gap-3 overflow-y-auto rounded-lg border border-border p-3">
          <RuleRadio name={`${base}-rule`} option={null} checked={value === null} onPick={onChange} />
          {models.map((m) => (
            <div key={m} className="flex flex-col gap-1">
              <p className="type-micro text-muted-foreground">{m}</p>
              {v.rules
                .filter((r) => r.model === m)
                .map((r) => (
                  <RuleRadio key={r.id} name={`${base}-rule`} option={r} checked={value === r.id} onPick={onChange} />
                ))}
            </div>
          ))}
        </div>
      ) : null}
      <p className="type-label text-muted-foreground">Next week&apos;s Today card shows it, with a mark for each graded trade.</p>
    </div>
  );
}

/** Your answer: Keep, Stop and Try as three prompts, and one rule to watch. Saving is explicit; a saved review reads as a note until Edit. */
function YourReview({ v, onSave }: { v: RepWeekReview; onSave?: SaveReview }) {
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

/** Closing the loop: how last week's rule to watch went this week. */
function LastWatch({ v }: { v: RepWeekReview }) {
  const w = v.lastWatch;
  if (!w) return null;
  return (
    <section aria-label="Last week's rule to watch" className="card-surface flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-3">
      <p className="flex items-start gap-2 text-sm">
        <Eye aria-hidden strokeWidth={1.5} className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <span>
          <span className="text-muted-foreground">Last week you chose to watch </span>
          <span className="font-medium">{w.rule.text}</span>
          <span className="text-muted-foreground"> ({w.rule.model})</span>
        </span>
      </p>
      <p className="flex items-center gap-2 text-sm">
        {w.decided ? (
          <>
            <RuleMarks marks={w.marks} />
            <span className="tabular-nums">
              kept {w.kept} of {w.decided}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">Not graded this week</span>
        )}
      </p>
    </section>
  );
}

/**
 * The weekly review (audit P1-2): the week as a picture on the left, your Keep / Stop / Try and
 * one rule to watch on the right. Shared by the lab and the app.
 */
export function WeekReview({ review: v, onSave }: { review: RepWeekReview; onSave?: SaveReview }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="type-page-title text-balance">Weekly review · {v.label}</h1>
          <p className="type-label text-muted-foreground">{v.rangeLabel} · Monday to Friday · Active live accounts</p>
        </div>
        {/* On a narrow screen the form sits below the week: one way straight to it. */}
        <a
          href="#review-yours"
          onClick={() => requestAnimationFrame(() => document.querySelector<HTMLElement>("#review-yours-form input, #review-yours-edit")?.focus())}
          className={cn(linkCls, "xl:hidden")}
        >
          Write your review
        </a>
      </div>
      <WeekPicker v={v} />
      <LastWatch v={v} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(380px,440px)]">
        <div className="flex flex-col gap-6">
          <TheWeek v={v} />
          {v.figures.trades ? <RulesMissed v={v} /> : null}
          <BreaksAndMistakes v={v} />
        </div>
        <YourReview key={v.monday + (v.saved ? "s" : "n")} v={v} onSave={onSave} />
      </div>
    </div>
  );
}

/** "Review this week" in a recap's header and on the Today banner. */
export function ReviewWeekLink({ href, className }: { href: string; className?: string }) {
  return (
    <Link href={href as Route} className={cn(buttonVariants({ variant: "outline" }), className)}>
      Review this week
    </Link>
  );
}
