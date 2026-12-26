"use client";

import { adoptEntry, encodeDraft, restoreCloseDraft, restorePlanDraft } from "./adopt-entry";
import type { LetterGrade } from "@chartemis/core";
import { Check, Circle, Flag, RotateCcw } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { GradeMark } from "@/components/grade-mark";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { LaurelGlyph } from "@/components/glyphs/glyphs";
import { ScalePills } from "./scale-pills";
import { FillInPlan } from "./fill-in-plan";
import { formatR, pairLabel } from "@/lib/format";
import type { JournalResult } from "@/lib/journal/actions";
import type { CloseSummary } from "@/lib/journal/close-summary";
import type { CarriedLine, JournalDay, TodaySummary } from "@/lib/journal/data";
import type { ProgressCheckRow } from "@/lib/progress/view";
import { cn } from "@/lib/utils";

export type TodayTab = "prepare" | "close";

export interface TodayActions {
  readonly saveEntry: (day: string, rev: number, input: { plan: string | null; mood: number | null; sleep: number | null; confidence: number | null; note: string | null; tomorrow?: string | null }) => Promise<JournalResult>;
  readonly setClosed: (day: string, closed: boolean, rev: number) => Promise<JournalResult>;
}

export interface CloseTradeGrade {
  readonly letter: LetterGrade | null;
  readonly score?: { readonly passed: number; readonly total: number } | null;
  readonly discretionary?: boolean;
  readonly model?: string | null;
}

export interface TodayLinks {
  readonly prepare: string;
  readonly close: string;
  readonly grade: string;
  readonly progress: string;
  /** A trade's page is this prefix plus its id (a string: it crosses from the server page). */
  readonly trade: string;
}

/** A solid focus outline (3:1 on both themes), as the shared controls use. */
const FOCUS = "rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-ring";
const SCALE: Readonly<Record<string, string>> = { Mood: "1 low · 10 high", Sleep: "1 poor · 10 rested", Confidence: "1 low · 10 high" };
const signClass = (r: number | null) => (r === null ? "text-muted-foreground" : r > 0 ? "text-laurel" : r < 0 ? "text-terracotta" : "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;


const clockIn = (iso: string, tz: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(iso));
const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Today (4D-i; design-direction §2.6, 3R-iv): Prepare → Grade → Close on your own day. Prepare is
 * the plan (its first-saved time is kept for Journal by, Q72) beside the Today card; Grade is the
 * queue; Close is mood, sleep, confidence, the day note and Close day. A closed day is read only
 * until it is reopened. Every save goes through the 0022 functions; a refusal shows in words.
 */
export function LiveToday({
  tab,
  day,
  entry,
  summary,
  close: closeView,
  tradeGrades,
  carried,
  journal,
  timeZone,
  template,
  todayCard,
  screenshots,
  actions,
  links,
}: {
  tab: TodayTab;
  day: string;
  entry: JournalDay;
  summary: TodaySummary;
  /** What the day meant (audit P1-3), from today's stored grades; null when they couldn't be read. Close only. */
  close?: CloseSummary | null;
  /** Per-trade grade & model badge info for Close trade rows (P2-4). */
  tradeGrades?: Readonly<Record<string, CloseTradeGrade>>;
  /** The last journal day's line for tomorrow, shown on Prepare (audit P1-3). */
  carried?: CarriedLine | null;
  /** Today's Journal by check, when the rule is on. */
  journal: ProgressCheckRow | null;
  timeZone: string;
  /** Your Daily default template (or your first day template); null with none (4E-i: templates are yours). */
  template: { readonly name: string; readonly body: string } | null;
  todayCard: ReactNode;
  /** Today's screenshots under the plan (4E-ii, design-direction §2.6). */
  screenshots?: ReactNode;
  actions: TodayActions;
  links: TodayLinks;
}) {
  const router = useRouter();
  // S7: the signed-in design of Prepare (readiness plan 5.1); the lab shows it with `?design=premium`.
  const premium = usePremiumDashboard();
  const [rev, setRev] = useState(entry.rev);
  const [plan, setPlan] = useState(entry.plan ?? "");
  const [mood, setMood] = useState<number | null>(entry.mood);
  const [sleep, setSleep] = useState<number | null>(entry.sleep);
  const [confidence, setConfidence] = useState<number | null>(entry.confidence);
  const [note, setNote] = useState(entry.note ?? "");
  const [tomorrow, setTomorrow] = useState(entry.tomorrow ?? "");
  const closed = entry.closedAt !== null;

  // Draft recovery & leave guards are scoped strictly to the active tab (P0-7):
  // Prepare never leaks into Close, and Close gets its own draft recovery & beforeunload guard.
  const savedPlan = useRef(entry.plan ?? "");
  const savedClose = useRef({
    mood: entry.mood,
    sleep: entry.sleep,
    confidence: entry.confidence,
    note: entry.note ?? "",
    tomorrow: entry.tomorrow ?? "",
  });
  const planDraftKey = `chartemis.plan-draft.${day}`;
  const closeDraftKey = `chartemis.close-draft.${day}`;
  // Bumped when a newer saved entry is adopted, so the draft effects re-check what is still unsaved.
  const [savedVersion, setSavedVersion] = useState(0);

  // Prepare draft: restore after hydration only on Prepare when not closed.
  useEffect(() => {
    if (tab !== "prepare" || closed) return;
    try {
      const draft = restorePlanDraft(window.localStorage.getItem(planDraftKey), savedPlan.current);
      if (draft !== null) setPlan(draft);
    } catch {}
  }, [tab, closed, planDraftKey]);

  // Prepare draft: persist and guard beforeunload only on Prepare.
  useEffect(() => {
    if (tab !== "prepare" || closed) return;
    const dirty = plan !== savedPlan.current;
    try {
      if (!dirty) window.localStorage.removeItem(planDraftKey);
      else window.localStorage.setItem(planDraftKey, encodeDraft(plan, savedPlan.current));
    } catch {}
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [tab, closed, plan, planDraftKey, savedVersion]);

  // Close draft: restore after hydration only on Close when not closed.
  useEffect(() => {
    if (tab !== "close" || closed) return;
    try {
      // Only the fields changed in the draft come back; the rest stay as last saved (N3: a remote save
      // adopted while you were on Prepare is never undone by a stale Close draft).
      const draft = restoreCloseDraft(window.localStorage.getItem(closeDraftKey), savedClose.current);
      if (!draft) return;
      setMood(draft.mood);
      setSleep(draft.sleep);
      setConfidence(draft.confidence);
      setNote(draft.note);
      setTomorrow(draft.tomorrow);
    } catch {}
  }, [tab, closed, closeDraftKey]);

  // Close draft: persist and guard beforeunload only on Close.
  useEffect(() => {
    if (tab !== "close" || closed) return;
    const s = savedClose.current;
    const dirty = mood !== s.mood || sleep !== s.sleep || confidence !== s.confidence || note !== s.note || tomorrow !== s.tomorrow;
    try {
      if (!dirty) window.localStorage.removeItem(closeDraftKey);
      else window.localStorage.setItem(closeDraftKey, encodeDraft({ mood, sleep, confidence, note, tomorrow }, s));
    } catch {}
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [tab, closed, mood, sleep, confidence, note, tomorrow, closeDraftKey, savedVersion]);

  const [status, setStatus] = useState<string | null>(null);
  /** Typing after a save: "Saved." no longer holds. */
  const typed = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setStatus((s) => (s === "Saved." ? "Unsaved changes." : s));
  };
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  /**
   * Close day and Reopen: the fields wait for the writes and then for the page to show the day that way, so
   * nothing is typed in between and lost (Codex, PR 271). `done` once the writes are in.
   */
  const [closing, setClosing] = useState<{ readonly to: boolean; readonly done: boolean } | null>(null);
  if (closing?.done && closing.to === closed) setClosing(null);
  const locked = closed || closing !== null;
  // What the fields hold now, for a save that ends after you typed more.
  const latest = useRef({ plan, mood, sleep, confidence, note, tomorrow });
  useEffect(() => {
    latest.current = { plan, mood, sleep, confidence, note, tomorrow };
  });

  // A newer saved entry reached the page (Reload after "Changed elsewhere", or a refresh after another
  // device saved): take its rev, so the next Save isn't refused again, and its values for every field
  // you haven't changed here. Fields you changed keep your text (premium plan N3, 17 Dec 2026).
  const seenRev = useRef(entry.rev);
  useEffect(() => {
    if (entry.rev <= seenRev.current) return;
    seenRev.current = entry.rev;
    setRev((r) => Math.max(r, entry.rev));
    const last = { plan: savedPlan.current, ...savedClose.current };
    const next = { plan: entry.plan ?? "", mood: entry.mood, sleep: entry.sleep, confidence: entry.confidence, note: entry.note ?? "", tomorrow: entry.tomorrow ?? "" };
    const merged = adoptEntry({ plan, mood, sleep, confidence, note, tomorrow }, last, next);
    setPlan(merged.plan);
    setMood(merged.mood);
    setSleep(merged.sleep);
    setConfidence(merged.confidence);
    setNote(merged.note);
    setTomorrow(merged.tomorrow);
    savedPlan.current = next.plan;
    savedClose.current = { mood: next.mood, sleep: next.sleep, confidence: next.confidence, note: next.note, tomorrow: next.tomorrow };
    setSavedVersion((v) => v + 1);
    setConflict(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- runs only when a newer saved entry arrives; reads the fields as typed then
  }, [entry]);
  // Closing a day with all three steps done: one brass sweep across the stepper (design refresh Phase 4).
  const [swept, setSwept] = useState(0);
  // Close day and Reopen share one place: when one turns into the other, focus follows it.
  const closeButton = useRef<HTMLButtonElement>(null);
  const reopenButton = useRef<HTMLButtonElement>(null);
  const wasClosed = useRef(closed);
  useEffect(() => {
    if (wasClosed.current === closed) return;
    wasClosed.current = closed;
    (closed ? reopenButton : closeButton).current?.focus();
  }, [closed]);

  const prepared = entry.planFirstSavedAt !== null;
  const graded = summary.ungraded === 0 && (summary.trades > 0 || closed);
  const done = [prepared, graded, closed].filter(Boolean).length;
  const stages = [
    { id: "prepare", label: "Prepare", done: prepared, at: entry.planFirstSavedAt ? clockIn(entry.planFirstSavedAt, timeZone) : null, href: links.prepare },
    { id: "grade", label: "Grade", done: graded, at: null, href: links.grade },
    { id: "close", label: "Close", done: closed, at: entry.closedAt ? clockIn(entry.closedAt, timeZone) : null, href: links.close },
  ];
  // P1-2: when prepared with 0 ungraded trades (including 0-trade days), advance the stepper to Close.
  const current = !prepared ? "prepare" : summary.ungraded > 0 ? "grade" : !closed ? "close" : null;

  /** Build the payload for the active tab without leaking the other tab's unsaved draft. */
  const savePayload = () =>
    tab === "prepare"
      ? {
          plan: plan.trim() ? plan : null,
          mood: savedClose.current.mood,
          sleep: savedClose.current.sleep,
          confidence: savedClose.current.confidence,
          note: savedClose.current.note.trim() ? savedClose.current.note : null,
          tomorrow: savedClose.current.tomorrow.trim() ? savedClose.current.tomorrow.trim() : null,
        }
      : {
          plan: savedPlan.current.trim() ? savedPlan.current : null,
          mood,
          sleep,
          confidence,
          note: note.trim() ? note : null,
          tomorrow: tomorrow.trim() ? tomorrow.trim() : null,
        };

  /**
   * Takes what was sent as saved. True when the fields still hold it; anything typed while it was saving stays
   * a draft on the new base (the draft effects write it again), never called saved (Codex, #271).
   */
  const markSaved = (sent: typeof latest.current): boolean => {
    const now = latest.current;
    const same = tab === "prepare" ? now.plan === sent.plan : (["mood", "sleep", "confidence", "note", "tomorrow"] as const).every((k) => now[k] === sent[k]);
    if (tab === "prepare") savedPlan.current = sent.plan;
    else savedClose.current = { mood: sent.mood, sleep: sent.sleep, confidence: sent.confidence, note: sent.note, tomorrow: sent.tomorrow };
    if (same)
      try {
        window.localStorage.removeItem(tab === "prepare" ? planDraftKey : closeDraftKey);
      } catch {}
    setSavedVersion((v) => v + 1);
    return same;
  };

  const save = async () => {
    if (busy || closing) return;
    setBusy(true);
    setStatus("Saving…");
    const sent = { plan, mood, sleep, confidence, note, tomorrow };
    const res = await actions.saveEntry(day, rev, savePayload());
    setBusy(false);
    if (res.ok) {
      const same = markSaved(sent);
      seenRev.current = res.rev;
      setRev(res.rev);
      setStatus(same ? "Saved." : "Unsaved changes.");
      setConflict(false);
      router.refresh();
    } else {
      setStatus(res.message);
      setConflict(!!res.conflict);
    }
  };
  const close = async (to: boolean) => {
    if (busy || closing) return;
    setBusy(true);
    setClosing({ to, done: false });
    setStatus(to ? "Closing the day…" : "Reopening…");
    const sent = { plan, mood, sleep, confidence, note, tomorrow };
    let current = rev;
    if (to) {
      // What you typed on Close is saved first, so closing never drops it (and never submits an abandoned Prepare draft).
      const saved = await actions.saveEntry(day, rev, savePayload());
      if (!saved.ok) {
        setBusy(false);
        setClosing(null);
        setStatus(saved.message);
        setConflict(!!saved.conflict);
        return;
      }
      markSaved(sent);
      current = saved.rev;
      seenRev.current = saved.rev;
      setRev(saved.rev);
    }
    const res = await actions.setClosed(day, to, current);
    setBusy(false);
    setClosing(res.ok ? { to, done: true } : null);
    if (res.ok) {
      seenRev.current = res.rev;
      setRev(res.rev);
      setStatus(to ? "Day closed." : "Day reopened.");
      if (to && prepared && summary.ungraded === 0) setSwept((n) => n + 1);
      router.refresh();
    } else {
      setStatus(res.message);
      setConflict(!!res.conflict);
    }
  };

  const statusLine = status ? (
    <p role="status" aria-live="polite" className={cn("type-label", conflict ? "text-warn" : "text-muted-foreground")}>
      {status}
      {conflict ? (
        <>
          {" "}
          <button type="button" className="underline underline-offset-4" onClick={() => router.refresh()}>
            Reload
          </button>
        </>
      ) : null}
    </p>
  ) : (
    <p role="status" aria-live="polite" className="sr-only" />
  );

  return (
    <div className="flex flex-col gap-6">
      <nav key={swept} aria-label="Today" className={cn("card-surface flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3", swept > 0 && "moment-sweep relative overflow-hidden")}>
        {/* The date is under the page's title. */}
        <p className="type-label text-muted-foreground tabular-nums">{done} of 3 done</p>
        {/* One stepper (V1.1 P1-8): each step is where you go for it; Prepare and Close are this page's two views. */}
        <ol className="flex flex-wrap items-center gap-1" aria-label="Today's steps">
          {stages.map((s) => (
            <li key={s.id} className="type-label flex items-center gap-1.5 text-muted-foreground">
              <Link
                href={s.href as Route}
                aria-current={s.id === tab ? "page" : s.id === current ? "step" : undefined}
                className={cn(
                  FOCUS,
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-3 transition-colors hover:text-foreground",
                  // The open tab is underlined, as Tabs; only the step that is due carries the dot (ui-reviewer: never two "current" marks).
                  s.id === tab ? "text-foreground underline decoration-2 underline-offset-8" : s.done || s.id === current ? "text-foreground" : "",
                )}
              >
                {s.done ? <Check aria-hidden strokeWidth={2} className="size-3.5" /> : s.id === current ? <span aria-hidden className="size-2 rounded-full bg-moonlight" /> : <Circle aria-hidden strokeWidth={1.5} className="size-3" />}
                {s.label}
                {s.done && s.at ? <span className="tabular-nums text-muted-foreground">{s.at}</span> : null}
              </Link>
              {s.id === "grade" && summary.ungraded > 0 ? <span className="tabular-nums">· {summary.ungraded} to grade</span> : null}
              <span className="sr-only">{s.done ? ", done" : s.id === current ? ", now" : ", to do"}</span>
            </li>
          ))}
        </ol>
      </nav>

      {tab === "prepare" ? (
        <div className={cn(premium && "@container/today")} data-today-preview={premium ? "s7" : undefined}>
        <div
          className={cn(
            "grid grid-cols-1 items-start gap-6",
            premium
              ? "@min-[1000px]/today:grid-cols-[minmax(0,1fr)_minmax(340px,420px)] @min-[1000px]/today:grid-rows-[auto_1fr] @min-[1680px]/today:grid-cols-[minmax(0,5fr)_minmax(0,3fr)_minmax(0,4fr)]"
              : "xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] 2xl:grid-cols-[minmax(0,960px)_420px] 3xl:grid-cols-[minmax(0,960px)_420px_420px]",
          )}
        >
          <section aria-labelledby="today-plan" className={cn("card-surface flex flex-col gap-3 p-5", premium && "@min-[1000px]/today:row-span-2")}>
            {closed ? (
              <p role="note" className="type-label text-muted-foreground">
                Day closed at {clockIn(entry.closedAt!, timeZone)}.{" "}
                <Link href={links.close as Route} className={cn(FOCUS, "underline underline-offset-4")}>
                  Reopen it on Close
                </Link>{" "}
                to change the plan.
              </p>
            ) : null}
            {carried ? (
              <p className="type-body rounded-md border-l-2 border-moonlight bg-raised px-3 py-2">
                <span className="type-label block text-muted-foreground">From your close on {dayLabel(carried.day).replace(/ \d{4}$/, "")}</span>
                {carried.text}
              </p>
            ) : null}
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="today-plan" className="type-card-title">
                Plan
              </h2>
              {entry.planFirstSavedAt ? (
                <p className="type-label text-muted-foreground">
                  First saved {clockIn(entry.planFirstSavedAt, timeZone)}
                  {journal?.late ? <span className="ml-1.5 rounded-sm bg-raised px-1.5">late</span> : null}
                  {journal?.outcome === "missed" ? <span className="ml-1.5 text-warn">after the first entry</span> : null}
                </p>
              ) : (
                <p className="type-label text-muted-foreground">Not saved yet</p>
              )}
            </div>
            {template ? (
              <FillInPlan template={template} plan={plan} onChange={typed(setPlan)} disabled={locked} busy={busy} aligned={premium} />
            ) : (
              <Textarea
                aria-label="Today's plan"
                value={plan}
                onChange={(e) => typed(setPlan)(e.currentTarget.value)}
                disabled={locked}
                aria-busy={busy}
                maxLength={20_000}
                className={cn("max-h-[75vh] leading-relaxed [field-sizing:content]", premium ? "min-h-60" : "min-h-[560px]")}
                placeholder="Your bias, the levels you'll watch and the trigger you'll wait for."
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} disabled={closed} aria-disabled={busy || closing !== null || undefined}>
                Save plan
              </Button>
              {statusLine}
            </div>
            <p className="type-label text-muted-foreground">{premium ? "Plan time locks on first save." : "The first time you save a plan is kept for Journal by; later edits never move it."}</p>
            {premium ? null : screenshots}
          </section>
          {/* On ultrawide the stack becomes its own columns (Today card, then the calendar). On a phone it comes
              before the plan: checking what you can still lose is the first phone job (V1.1 P0-8). */}
          <div
            className={cn(
              "peer flex min-w-0 flex-col gap-6 max-md:order-first",
              // Three columns: the Today card over the screenshots, then the calendar.
              premium ? "@min-[1680px]/today:contents @min-[1680px]/today:[&>*:nth-child(2)]:col-start-3 @min-[1680px]/today:[&>*:nth-child(2)]:row-span-2 @min-[1680px]/today:[&>*:nth-child(2)]:row-start-1" : "3xl:contents",
            )}
          >
            {todayCard}
          </div>
          {/* The day's screenshots are their own card, under the shorter column, or the third column when there is no calendar to hold it. */}
          {premium && screenshots ? <div className="card-surface min-w-0 p-5 pt-3 @min-[1000px]/today:col-start-2 @min-[1000px]/today:row-start-2 @min-[1680px]/today:peer-not-has-[>*:nth-child(2)]:col-start-3 @min-[1680px]/today:peer-not-has-[>*:nth-child(2)]:row-start-1">{screenshots}</div> : null}
        </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(240px,320px)_minmax(0,1fr)] 2xl:grid-cols-[320px_minmax(0,880px)]">
          <section aria-labelledby="today-result" className="card-surface flex flex-col gap-2 p-5">
            <h2 id="today-result" className="type-label text-muted-foreground">
              Today&apos;s result
            </h2>
            <p className={cn("type-kpi-hero tabular-nums", summary.netR === null ? "text-muted-foreground" : summary.netR > 0 ? "text-laurel" : summary.netR < 0 ? "text-terracotta" : "")}>
              {summary.netR === null ? "—" : formatR(summary.netR)}
            </p>
            <p className="type-label text-muted-foreground">
              {summary.trades === 0 ? "No trades today" : `${summary.trades} ${summary.trades === 1 ? "trade" : "trades"}${summary.withR < summary.trades ? ` · ${summary.withR} with R` : ""}`}
            </p>
            {closeView === null ? (
              <p role="note" className="type-label text-muted-foreground">Today&apos;s grades couldn&apos;t be read, so the summary waits.</p>
            ) : closeView && closeView.graded > 0 ? (
              <DaySummary s={closeView} />
            ) : closeView && summary.trades > 0 ? (
              <p className="type-label text-muted-foreground">Grade today&apos;s trades to see how the day kept your rules.</p>
            ) : null}
            {closeView?.bias || (closeView && closeView.sides.length) ? <PlanAgainstOutcome s={closeView} /> : null}
            {summary.ungraded > 0 ? (
              // The next step while trades wait: the screen's primary action (closing still works).
              <Link href={links.grade as Route} className={cn(buttonVariants(), "mt-2 self-start")}>
                Grade {summary.ungraded} {summary.ungraded === 1 ? "trade" : "trades"}
              </Link>
            ) : null}
            <Link href={links.progress as Route} className={cn(FOCUS, "type-label mt-2 self-start text-muted-foreground underline-offset-4 hover:text-foreground hover:underline")}>
              Today&apos;s rules on Progress
            </Link>
          </section>
          <div className="flex flex-col gap-6">
          {summary.rows.length ? (
            <section aria-labelledby="today-trades" className="card-surface flex flex-col gap-2 p-5">
              <h2 id="today-trades" className="type-card-title">
                Your trades
              </h2>
              <ul className="flex flex-col">
                {summary.rows.map((t) => {
                  const g = tradeGrades?.[t.id];
                  return (
                    <li key={t.id} className="flex min-h-10 flex-wrap items-center justify-between gap-3 border-t border-border py-2">
                      <span className="flex flex-wrap items-center gap-2">
                        <Link href={`${links.trade}${t.id}` as Route} className={cn(FOCUS, "type-body underline-offset-4 hover:underline")}>
                          {clockIn(t.openedAt, timeZone)} · {pairLabel(t.symbol)} · {t.direction === "long" ? "Long" : "Short"}
                        </Link>
                        {g?.model ? <span className="type-label text-muted-foreground">· {g.model}</span> : null}
                      </span>
                      <span className="flex items-center gap-3">
                        <span className={cn("tabular-nums", t.r === null ? "text-muted-foreground" : t.r > 0 ? "text-laurel" : t.r < 0 ? "text-terracotta" : "")}>{t.r === null ? "No R" : formatR(t.r)}</span>
                        {g ? (
                          <GradeMark letter={g.letter} score={g.score} discretionary={g.discretionary} size="sm" />
                        ) : (
                          <span className="type-label text-muted-foreground">{t.graded ? "Graded" : t.toGrade ? "To grade" : "Open"}</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="today-close" className="card-surface flex flex-col gap-4 p-5">
            <h2 id="today-close" className="type-card-title">
              Close the day
            </h2>
            {closed ? (
              // A closed day reads as text, so every value can still be reached and copied (Reopen to change it).
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
                {([["Mood", mood], ["Sleep", sleep], ["Confidence", confidence]] as const).map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="type-label text-muted-foreground">{k}</dt>
                    <dd className="type-body tabular-nums">{v === null ? "Not set" : `${v} of 10`}</dd>
                  </div>
                ))}
                <dt className="type-label text-muted-foreground">Day note</dt>
                <dd className="type-body whitespace-pre-wrap">{note.trim() ? note : "None"}</dd>
                <dt className="type-label text-muted-foreground">For tomorrow</dt>
                <dd className="type-body">{tomorrow.trim() ? tomorrow.trim() : "None"}</dd>
              </dl>
            ) : (
              <>
            <div className="flex flex-col gap-4">
              <ScalePills label="Mood" hint={SCALE.Mood!} value={mood} onChange={typed(setMood)} disabled={locked} />
              <ScalePills label="Sleep" hint={SCALE.Sleep!} value={sleep} onChange={typed(setSleep)} disabled={locked} />
              <ScalePills label="Confidence" hint={SCALE.Confidence!} value={confidence} onChange={typed(setConfidence)} disabled={locked} />
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="type-label text-muted-foreground">Day note</span>
              <Textarea
                value={note}
                onChange={(e) => typed(setNote)(e.currentTarget.value)}
                disabled={locked}
                maxLength={20_000}
                rows={3}
                className="min-h-[88px] max-h-[50vh] [field-sizing:content]"
                placeholder="What went to plan, and what didn't."
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="type-label text-muted-foreground">One thing for tomorrow</span>
              <Input
                value={tomorrow}
                onChange={(e) => typed(setTomorrow)(e.currentTarget.value.replace(/[\r\n]+/g, " "))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void save();
                  }
                }}
                disabled={locked}
                maxLength={280}
                placeholder="Wait for the New York open before any entry."
                aria-describedby="today-tomorrow-hint"
              />
              <span id="today-tomorrow-hint" className="type-micro text-muted-foreground">
                Shows at the top of tomorrow&apos;s Prepare.
              </span>
            </label>
              </>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {closed ? (
                <>
                  <p className="type-label text-muted-foreground">Closed at {clockIn(entry.closedAt!, timeZone)}</p>
                  <Button ref={reopenButton} variant="outline" onClick={() => close(false)} aria-disabled={busy || closing !== null || undefined}>
                    <RotateCcw aria-hidden strokeWidth={1.5} /> Reopen
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={save} aria-disabled={busy || closing !== null || undefined}>
                    Save
                  </Button>
                  {/* Gold only once nothing is left to grade (Grade leads before then); closing still works. */}
                  <Button ref={closeButton} variant={summary.ungraded > 0 ? "outline" : "default"} onClick={() => close(true)} aria-disabled={busy || closing !== null || undefined}>
                    <Flag aria-hidden strokeWidth={1.5} /> Close day
                  </Button>
                </>
              )}
              {statusLine}
            </div>
            {!closed ? <p className="type-label text-muted-foreground">Close day saves what you typed; a closed day is read only until you reopen it.</p> : null}
          </section>
          </div>
        </div>
      )}
    </div>
  );
}

/** Today's grades in a few lines (audit P1-3): Discipline, rule breaks, model passes, A+ and the rules missed. */
function DaySummary({ s }: { s: CloseSummary }) {
  return (
    <div className="mt-2 flex flex-col gap-3 border-t border-border pt-3">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        <dt className="type-label text-muted-foreground">Discipline</dt>
        <dd className="type-body tabular-nums">{s.discipline === null ? "—" : `${Math.round(s.discipline)}%`}</dd>
        <dt className="type-label text-muted-foreground">Rule breaks</dt>
        <dd className="type-body tabular-nums">
          {s.ruleBreaks.count}
          {s.ruleBreaks.count ? (
            <span className={cn("type-label", signClass(s.ruleBreaks.netR))}>
              {" · "}
              {s.ruleBreaks.netR === null ? "no R" : formatR(s.ruleBreaks.netR)}
              {s.ruleBreaks.withR < s.ruleBreaks.count && s.ruleBreaks.netR !== null ? ` (${s.ruleBreaks.withR} with R)` : ""}
            </span>
          ) : null}
        </dd>
        <dt className="type-label text-muted-foreground">Passed model</dt>
        <dd className="type-body tabular-nums">
          {s.ruled ? `${s.within} of ${s.ruled}` : "—"}
          {s.discretionary ? <span className="type-label text-muted-foreground"> · {plural(s.discretionary, "discretionary", "discretionary")}</span> : null}
        </dd>
        <dt className="type-label text-muted-foreground">A+</dt>
        <dd className="type-body inline-flex items-center gap-1 tabular-nums">
          {s.aPlus > 0 ? (
            <span className="inline-flex text-bronze" aria-hidden="true">
              <LaurelGlyph size={14} />
            </span>
          ) : null}
          {s.aPlus}
        </dd>
      </dl>
      {s.missed.length ? (
        <div className="flex flex-col gap-1">
          <p className="type-label flex items-baseline justify-between gap-3 text-muted-foreground">
            <span>Rules missed today</span>
            <span className="shrink-0">Net R of those trades</span>
          </p>
          <ul className="flex flex-col gap-1">
            {s.missed.slice(0, 3).map((m) => (
              <li key={m.text} className="type-label flex items-baseline justify-between gap-3">
                <span className="min-w-0">{m.text}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {m.times > 1 ? `×${m.times} · ` : ""}
                  <span className={signClass(m.r)}>{m.r === null ? "no R" : formatR(m.r)}</span>
                </span>
              </li>
            ))}
          </ul>
          {s.missed.length > 3 ? <p className="type-micro text-muted-foreground">and {plural(s.missed.length - 3, "more rule")}</p> : null}
        </div>
      ) : s.ruled ? (
        <p className="type-label text-muted-foreground">No rule missed today.</p>
      ) : null}
    </div>
  );
}

/** The plan's bias beside the day's trades by side (audit P1-3). Shown side by side; no verdict on it. */
function PlanAgainstOutcome({ s }: { s: CloseSummary }) {
  return (
    <div className="mt-1 flex flex-col gap-1 border-t border-border pt-3">
      <p className="type-label text-muted-foreground">Plan and outcome</p>
      <p className="type-label">
        <span className="text-muted-foreground">Bias: </span>
        {s.bias ?? <span className="text-muted-foreground">none written</span>}
      </p>
      {s.sides.length ? (
        <p className="type-label tabular-nums">
          <span className="text-muted-foreground">Traded: </span>
          {s.sides.map((x, i) => (
            <span key={x.side}>
              {i ? " · " : ""}
              {x.trades} {x.side} <span className={signClass(x.netR)}>{x.netR === null ? "no R" : formatR(x.netR)}</span>
            </span>
          ))}
        </p>
      ) : (
        <p className="type-label text-muted-foreground">No trades today.</p>
      )}
    </div>
  );
}
