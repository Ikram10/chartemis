"use client";

import { Check, Circle, Flag, RotateCcw } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BowGlyph, MoonPhaseGlyph, type MoonPhase } from "@/components/glyphs/glyphs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
}

/** The moon fills a third per moment (design-direction §6): new, a third, two thirds, full. */
const moonOf = (done: number): MoonPhase => (done >= 3 ? "full" : done === 2 ? "gibbous" : done === 1 ? "crescent" : "new");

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
  template: { readonly name: string; readonly body: string };
  todayCard: ReactNode;
  actions: TodayActions;
  links: TodayLinks;
}) {
  const router = useRouter();
  const [rev, setRev] = useState(entry.rev);
  const [plan, setPlan] = useState(entry.plan ?? "");
  const [mood, setMood] = useState<number | null>(entry.mood);
  const [sleep, setSleep] = useState<number | null>(entry.sleep);
  const [confidence, setConfidence] = useState<number | null>(entry.confidence);
  const [note, setNote] = useState(entry.note ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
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
    setBusy(true);
    setStatus("Saving…");
    const res = await actions.saveEntry(day, rev, { plan: plan.trim() ? plan : null, mood, sleep, confidence, note: note.trim() ? note : null });
    setBusy(false);
    if (res.ok) {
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
      router.refresh();
    } else {
      setStatus(res.message);
      setConflict(!!res.conflict);
    }
  };

  const statusLine = status ? (
    <p role="status" aria-live="polite" className={cn("type-label", conflict ? "text-ochre" : "text-muted-foreground")}>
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="type-body text-muted-foreground">{dayLabel(day)}</p>
        <nav aria-label="Today" className="inline-flex h-9 items-center gap-0.5 rounded-md bg-raised p-0.5">
          {(
            [
              ["prepare", "Prepare", links.prepare],
              ["close", "Close", links.close],
            ] as const
          ).map(([id, label, href]) => (
            <Link
              key={id}
              href={href as Route}
              aria-current={id === tab ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-sm px-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                id === tab ? "segment-active" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="card-surface flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
        <div className="flex items-center gap-3">
          <BowGlyph size={32} aria-hidden className="text-bronze" />
          <MoonPhaseGlyph phase={moonOf(done)} size={40} aria-hidden />
          <p className="type-label text-muted-foreground tabular-nums">{done} of 3 done</p>
        </div>
        <ol className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Today's steps">
          {stages.map((s) => (
            <li key={s.id} aria-current={s.id === current ? "step" : undefined} className="type-label flex items-center gap-1.5 text-muted-foreground">
              {s.done ? <Check aria-hidden strokeWidth={2} className="size-3.5 text-foreground" /> : s.id === current ? <span aria-hidden className="size-2 rounded-full bg-moonlight" /> : <Circle aria-hidden strokeWidth={1.5} className="size-3" />}
              <Link href={s.href as Route} className={cn("underline-offset-4 hover:text-foreground hover:underline", (s.done || s.id === current) && "text-foreground")}>
                {s.label}
              </Link>
              {s.id === "grade" && summary.ungraded > 0 ? <span className="tabular-nums">· {summary.ungraded} to grade</span> : null}
              {s.done && s.at ? <span className="tabular-nums">{s.at}</span> : null}
              <span className="sr-only">{s.done ? ", done" : s.id === current ? ", now" : ", to do"}</span>
            </li>
          ))}
        </ol>
      </div>

      {tab === "prepare" ? (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
          <section aria-labelledby="today-plan" className="card-surface flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 id="today-plan" className="type-card-title">
                Plan
              </h2>
              {entry.planFirstSavedAt ? (
                <p className="type-label text-muted-foreground">
                  First saved {clockIn(entry.planFirstSavedAt, timeZone)}
                  {journal?.late ? <span className="ml-1.5 rounded-sm bg-raised px-1.5">late</span> : null}
                  {journal?.outcome === "missed" ? <span className="ml-1.5 text-ochre">after the first entry</span> : null}
                </p>
              ) : (
                <p className="type-label text-muted-foreground">Not saved yet</p>
              )}
              {!plan.trim() && !closed ? (
                <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setPlan(template.body)}>
                  Start from the {template.name}
                </Button>
              ) : null}
            </div>
            <Textarea
              aria-label="Today's plan"
              value={plan}
              onChange={(e) => setPlan(e.currentTarget.value)}
              disabled={closed || busy}
              maxLength={20_000}
              className="min-h-[360px] font-mono text-[13px] leading-relaxed"
              placeholder="Your bias, the levels you'll watch and the trigger you'll wait for."
            />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} disabled={closed || busy}>
                Save plan
              </Button>
              {statusLine}
            </div>
            <p className="type-label text-muted-foreground">The first time you save a plan is kept for Journal by; later edits never move it.</p>
          </section>
          {todayCard}
        </div>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(240px,320px)_minmax(0,1fr)]">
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
              <Link href={links.grade as Route} className="type-label text-ochre underline underline-offset-4">
                {summary.ungraded} still to grade
              </Link>
            ) : null}
            <Link href={links.progress as Route} className="type-label mt-2 text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              Today&apos;s rules on Progress
            </Link>
          </section>
          <section aria-labelledby="today-close" className="card-surface flex flex-col gap-4 p-5">
            <h2 id="today-close" className="type-card-title">
              Close the day
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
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
                    disabled={closed || busy}
                    onChange={(e) => set(e.currentTarget.value ? Number(e.currentTarget.value) : null)}
                    className="h-9 rounded-md border border-(--control-border) bg-surface px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <option value="">Not set</option>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <label className="flex flex-col gap-1.5">
              <span className="type-label text-muted-foreground">Day note</span>
              <Textarea
                value={note}
                onChange={(e) => setNote(e.currentTarget.value)}
                disabled={closed || busy}
                maxLength={20_000}
                className="min-h-[200px]"
                placeholder="What went to plan, what didn't, and the one thing to change tomorrow."
              />
            </label>
            <div className="flex flex-wrap items-center gap-3">
              {closed ? (
                <>
                  <p className="type-label text-muted-foreground">Closed at {clockIn(entry.closedAt!, timeZone)}</p>
                  <Button variant="outline" onClick={() => close(false)} disabled={busy}>
                    <RotateCcw aria-hidden strokeWidth={1.5} /> Reopen
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" onClick={save} disabled={busy}>
                    Save
                  </Button>
                  {/* Gold only once nothing is left to grade; closing still works, Grade then stays open. */}
                  <Button variant={summary.ungraded > 0 ? "secondary" : "default"} onClick={() => close(true)} disabled={busy}>
                    <Flag aria-hidden strokeWidth={1.5} /> Close day
                  </Button>
                </>
              )}
              {statusLine}
            </div>
            {!closed ? <p className="type-label text-muted-foreground">Close day saves what you typed; a closed day is read only until you reopen it.</p> : null}
          </section>
        </div>
      )}
    </div>
  );
}
