"use client";

import { Check, Circle, Flag, RotateCcw } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FillInPlan } from "./fill-in-plan";
import { formatR } from "@/lib/format";
import type { JournalResult } from "@/lib/journal/actions";
import type { JournalDay, TodaySummary } from "@/lib/journal/data";
import type { ProgressCheckRow } from "@/lib/progress/view";
import { cn } from "@/lib/utils";

export type TodayTab = "prepare" | "close";

export interface TodayActions {
  readonly saveEntry: (day: string, rev: number, input: { plan: string | null; mood: number | null; sleep: number | null; confidence: number | null; note: string | null }) => Promise<JournalResult>;
  readonly setClosed: (day: string, closed: boolean, rev: number) => Promise<JournalResult>;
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
  /** Today's Journal by check, when the rule is on. */
  journal: ProgressCheckRow | null;
  timeZone: string;
  /** Your Daily Journal default template (or your first day template); null with none (4E-i: templates are yours). */
  template: { readonly name: string; readonly body: string } | null;
  todayCard: ReactNode;
  /** Today's screenshots under the plan (4E-ii, design-direction §2.6). */
  screenshots?: ReactNode;
  actions: TodayActions;
  links: TodayLinks;
}) {
  const router = useRouter();
  const [rev, setRev] = useState(entry.rev);
  const [plan, setPlan] = useState(entry.plan ?? "");
  // The plan as last saved: typing that isn't saved yet is kept in this browser for the day and
  // guarded on leave, so a refresh never loses the morning's work (ux-reviewer; as grading drafts, Q137).
  const savedPlan = useRef(entry.plan ?? "");
  const draftKey = `chartemis.plan-draft.${day}`;
  useEffect(() => {
    try {
      const draft = window.localStorage.getItem(draftKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restored after hydration, as grading drafts are
      if (draft !== null && draft !== savedPlan.current) setPlan(draft);
    } catch {}
  }, [draftKey]);
  useEffect(() => {
    try {
      if (plan === savedPlan.current) window.localStorage.removeItem(draftKey);
      else window.localStorage.setItem(draftKey, plan);
    } catch {}
    if (plan === savedPlan.current) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [plan, draftKey]);
  const [mood, setMood] = useState<number | null>(entry.mood);
  const [sleep, setSleep] = useState<number | null>(entry.sleep);
  const [confidence, setConfidence] = useState<number | null>(entry.confidence);
  const [note, setNote] = useState(entry.note ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  // Closing a day with all three steps done: one brass sweep across the stepper (design refresh Phase 4).
  const [swept, setSwept] = useState(0);
  const closed = entry.closedAt !== null;

  const prepared = entry.planFirstSavedAt !== null;
  const graded = summary.ungraded === 0 && (summary.trades > 0 || closed);
  const done = [prepared, graded, closed].filter(Boolean).length;
  const stages = [
    { id: "prepare", label: "Prepare", done: prepared, at: entry.planFirstSavedAt ? clockIn(entry.planFirstSavedAt, timeZone) : null, href: links.prepare },
    { id: "grade", label: "Grade", done: graded, at: null, href: links.grade },
    { id: "close", label: "Close", done: closed, at: entry.closedAt ? clockIn(entry.closedAt, timeZone) : null, href: links.close },
  ];
  const current = stages.find((s) => !s.done)?.id ?? null;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setStatus("Saving…");
    const res = await actions.saveEntry(day, rev, { plan: plan.trim() ? plan : null, mood, sleep, confidence, note: note.trim() ? note : null });
    setBusy(false);
    if (res.ok) {
      savedPlan.current = plan;
      try {
        window.localStorage.removeItem(draftKey);
      } catch {}
      setRev(res.rev);
      setStatus("Saved.");
      setConflict(false);
      router.refresh();
    } else {
      setStatus(res.message);
      setConflict(!!res.conflict);
    }
  };
  const close = async (to: boolean) => {
    if (busy) return;
    setBusy(true);
    setStatus(to ? "Closing the day…" : "Reopening…");
    let current = rev;
    if (to) {
      // What you typed is saved first, so closing never drops it.
      const saved = await actions.saveEntry(day, rev, { plan: plan.trim() ? plan : null, mood, sleep, confidence, note: note.trim() ? note : null });
      if (!saved.ok) {
        setBusy(false);
        setStatus(saved.message);
        setConflict(!!saved.conflict);
        return;
      }
      current = saved.rev;
      setRev(saved.rev);
    }
    const res = await actions.setClosed(day, to, current);
    setBusy(false);
    if (res.ok) {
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
        <div className="flex items-center gap-3">
          <div className="flex flex-col">
            <p className="type-body">{dayLabel(day)}</p>
            <p className="type-label text-muted-foreground tabular-nums">{done} of 3 done</p>
          </div>
        </div>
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
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)] 2xl:grid-cols-[minmax(0,960px)_420px] 3xl:grid-cols-[minmax(0,960px)_420px_420px]">
          <section aria-labelledby="today-plan" className="card-surface flex flex-col gap-3 p-5">
            {closed ? (
              <p role="note" className="type-label text-muted-foreground">
                Day closed at {clockIn(entry.closedAt!, timeZone)}.{" "}
                <Link href={links.close as Route} className={cn(FOCUS, "underline underline-offset-4")}>
                  Reopen it on Close
                </Link>{" "}
                to change the plan.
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
              <FillInPlan template={template} plan={plan} onChange={setPlan} disabled={closed} busy={busy} />
            ) : (
              <Textarea
                aria-label="Today's plan"
                value={plan}
                onChange={(e) => setPlan(e.currentTarget.value)}
                disabled={closed}
                aria-busy={busy}
                maxLength={20_000}
                className="min-h-[560px] max-h-[75vh] leading-relaxed [field-sizing:content]"
                placeholder="Your bias, the levels you'll watch and the trigger you'll wait for."
              />
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} disabled={closed} aria-disabled={busy || undefined}>
                Save plan
              </Button>
              {statusLine}
            </div>
            <p className="type-label text-muted-foreground">The first time you save a plan is kept for Journal by; later edits never move it.</p>
            {screenshots}
          </section>
          {/* On ultrawide the stack becomes its own columns (Today card, then the calendar). On a phone it comes
              before the plan: checking what you can still lose is the first phone job (V1.1 P0-8). */}
          <div className="flex min-w-0 flex-col gap-6 max-md:order-first 3xl:contents">{todayCard}</div>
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
                {summary.rows.map((t) => (
                  <li key={t.id} className="flex min-h-10 items-center justify-between gap-3 border-t border-border py-2">
                    <Link href={`${links.trade}${t.id}` as Route} className={cn(FOCUS, "type-body underline-offset-4 hover:underline")}>
                      {clockIn(t.openedAt, timeZone)} · {t.symbol.length === 6 ? `${t.symbol.slice(0, 3)}/${t.symbol.slice(3)}` : t.symbol} · {t.direction === "long" ? "Long" : "Short"}
                    </Link>
                    <span className="flex items-center gap-3">
                      <span className={cn("tabular-nums", t.r === null ? "text-muted-foreground" : t.r > 0 ? "text-laurel" : t.r < 0 ? "text-terracotta" : "")}>{t.r === null ? "No R" : formatR(t.r)}</span>
                      <span className="type-label text-muted-foreground">{t.graded ? "Graded" : t.toGrade ? "To grade" : "Open"}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <section aria-labelledby="today-close" className="card-surface flex flex-col gap-4 p-5">
            <h2 id="today-close" className="type-card-title">
              Close the day
            </h2>
            <div className="flex flex-wrap gap-6">
              {(
                [
                  ["Mood", mood, setMood],
                  ["Sleep", sleep, setSleep],
                  ["Confidence", confidence, setConfidence],
                ] as const
              ).map(([label, value, set]) => (
                <label key={label} className="flex flex-col gap-1.5">
                  <span className="type-label text-muted-foreground">{label} (1–10)</span>
                  <select
                    value={value ?? ""}
                    disabled={closed}
                    onChange={(e) => set(e.currentTarget.value ? Number(e.currentTarget.value) : null)}
                    className="h-9 w-32 rounded-md border border-(--control-border) bg-surface px-2 text-sm outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring"
                  >
                    <option value="">Not set</option>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <span className="type-micro text-muted-foreground">{SCALE[label]}</span>
                </label>
              ))}
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="type-label text-muted-foreground">Day note</span>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.currentTarget.value)}
                disabled={closed}
                maxLength={20_000}
                className="min-h-[200px]"
                placeholder="What went to plan, what didn't, and the one thing to change tomorrow."
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {closed ? (
                <>
                  <p className="type-label text-muted-foreground">Closed at {clockIn(entry.closedAt!, timeZone)}</p>
                  <Button variant="outline" onClick={() => close(false)} aria-disabled={busy || undefined}>
                    <RotateCcw aria-hidden strokeWidth={1.5} /> Reopen
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={save} aria-disabled={busy || undefined}>
                    Save
                  </Button>
                  {/* Gold only once nothing is left to grade (Grade leads before then); closing still works. */}
                  <Button variant={summary.ungraded > 0 ? "outline" : "default"} onClick={() => close(true)} aria-disabled={busy || undefined}>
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
