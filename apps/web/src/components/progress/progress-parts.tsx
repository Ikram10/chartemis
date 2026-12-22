"use client";

import type { RuleOutcome } from "@chartemis/core";
import { CircleCheck, CircleDashed, CircleMinus, CircleX, Clock } from "lucide-react";
import type { ReactNode } from "react";
import type { ProgressCheckRow, ProgressDay, RuleSummary } from "@/lib/progress/view";
import { cn } from "@/lib/utils";
import { MASK, useViewMode } from "@/lib/view-mode";

/** Each outcome has an icon and a word; colour is never the only cue. A missed habit is a warning (ochre); crimson stays for rule breaks, laurel and terracotta for trade results. */
const OUTCOME: Record<RuleOutcome, { label: string; icon: typeof CircleCheck; tone: string }> = {
  met: { label: "Met", icon: CircleCheck, tone: "text-foreground" },
  missed: { label: "Missed", icon: CircleX, tone: "text-warn" },
  open: { label: "Open", icon: Clock, tone: "text-moonlight" },
  "not-applicable": { label: "No trades", icon: CircleMinus, tone: "text-muted-foreground" },
  "not-recorded": { label: "Not recorded", icon: CircleDashed, tone: "text-muted-foreground" },
};

/** A late plan still earns credit (Q72); an open journal says what it is due by. */
export function Outcome({ outcome, late = false, due = null }: { outcome: RuleOutcome; late?: boolean; due?: ProgressCheckRow["due"] }) {
  const o = late ? { ...OUTCOME.met, label: "Late · counted", icon: Clock } : OUTCOME[outcome];
  const Icon = o.icon;
  return (
    <span className={cn("type-label inline-flex items-center gap-1.5 whitespace-nowrap", o.tone)}>
      <Icon aria-hidden strokeWidth={1.5} className="size-4" />
      {o.label}
      {outcome === "open" && due === "before-first-entry" ? <span className="text-muted-foreground">· due before the first entry</span> : null}
    </span>
  );
}

/** Journal by 07:00: how many decided days were on time and how many late (Q72: the tooltip shows both). */
export const journalCounts = (days: readonly ProgressDay[]) => {
  const checks = days.flatMap((d) => d.checks.filter((c) => c.rule === "journal-by" && c.outcome === "met"));
  return { onTime: checks.filter((c) => !c.late).length, late: checks.filter((c) => c.late).length };
};

export function Card({ id, title, children, className, aside }: { id: string; title: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cn("card-surface flex flex-col gap-3 p-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 id={id} className="type-label whitespace-nowrap text-muted-foreground">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** "4 met of 4 decided · 1 open": the counts behind today's score, so a still-open rule is never read as missed. */
export function todayNote(met: number, decided: number, open: number, total: number) {
  const parts = [`${met} met of ${decided} decided`];
  if (open) parts.push(`${open} open until the day ends`);
  const other = total - decided - open;
  if (other) parts.push(`${other} not scored`);
  return parts.join(" · ");
}

const signedPct = (v: number) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;

/** A % of balance: masked in privacy (Q49), terracotta when it is a loss. */
function PctOfBalance({ pct: value, suffix }: { pct: number; suffix: string }) {
  const hidden = useViewMode((s) => s.mode) === "privacy";
  return (
    <span className="type-label text-muted-foreground tabular-nums">
      <span className={cn(!hidden && value < 0 && "text-terracotta")}>{hidden ? MASK : signedPct(value)}</span> {suffix}
    </span>
  );
}

export function CheckValue({ check }: { check: ProgressCheckRow }) {
  if (check.pctOfBalance !== undefined) return <PctOfBalance pct={check.pctOfBalance} suffix="worst dip of the day's start" />;
  return check.value ? <span className="type-label text-muted-foreground tabular-nums">{check.late ? check.value.replace(/ · late$/, "") : check.value}</span> : null;
}

export function Average({ average }: { average: RuleSummary["average"] }) {
  if (average.kind === "pct-of-balance") return <PctOfBalance pct={average.pct} suffix={average.suffix} />;
  return <span className="type-label text-muted-foreground tabular-nums">{average.text}</span>;
}

export const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);
export const days = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
