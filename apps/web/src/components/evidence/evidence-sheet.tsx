"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { GradeMark } from "@/components/grade-mark";
import { signedR } from "@/components/reports/stat-parts";
import { LowSamplePill } from "@/components/sample-size";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent } from "@/components/ui/sheet";
import { pairLabel, sideLabel } from "@/lib/format";
import type { Evidence, EvidenceRow } from "@/lib/evidence/evidence";
import { cn } from "@/lib/utils";
import { costButtonSelector, withEvidence } from "./cost-button";

/** What the page resolved for the `evidence=` in its URL (N05, docs/design/evidence-drilldown.md §2). */
export interface EvidenceView {
  /** The `evidence=` value this answers. */
  readonly param: string;
  /** The rule's text (as last graded) or the mistake's label. */
  readonly name: string;
  /** "SLQ" or "Mistakes": where the figure lives. */
  readonly context: string;
  readonly evidence: Evidence;
  /** A trade's page, by id: its Strategy tab (grade and rule results). */
  readonly tradeHref: Readonly<Record<string, string>>;
  /** The Trades table with these same trades. */
  readonly tradesHref: string;
  /** The header's dates, filters and accounts the evidence read: "1–30 Nov 2026 · All live accounts". */
  readonly scope: string;
  /** What the figure leaves out on its own, after the scope: "Discretionary trades left out". */
  readonly scopeNote?: string;
  /** Screenshots per trade, when read; absent: the column is left out. */
  readonly screenshots?: Readonly<Record<string, number>>;
}

const FIRST = 25;
const DAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = (key: string) => DAY.format(new Date(`${key}T00:00:00Z`));
const avg = (v: number | null) => (v === null ? "—" : signedR(v));
const trades = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;

function Row({ row, href, screenshots }: { row: EvidenceRow; href: string | undefined; screenshots: number | undefined }) {
  const shots = screenshots === undefined ? null : screenshots === 0 ? "no screenshot" : `${screenshots} ${screenshots === 1 ? "screenshot" : "screenshots"}`;
  const body = (
    <>
      <span className="w-20 shrink-0 tabular-nums max-sm:w-[4.5rem]">{dayLabel(row.day)}</span>
      <span className="min-w-0 flex-1 truncate">
        {pairLabel(row.symbol)}{" "}
        <span className="text-muted-foreground">
          <span className="max-sm:hidden">{sideLabel(row.direction).toLowerCase()}</span>
          <span className="sm:hidden" aria-hidden>
            {row.direction === "long" ? "L" : "S"}
          </span>
        </span>
      </span>
      <span className={cn("w-16 shrink-0 text-right font-semibold tabular-nums", row.r === null ? "text-muted-foreground" : row.r < 0 ? "text-terracotta" : row.r > 0 ? "text-laurel" : "")}>{row.r === null ? "No R" : signedR(row.r)}</span>
      <span className="w-14 shrink-0">
        <GradeMark letter={row.letter ?? null} score={row.score} discretionary={row.discretionary} size="sm" align />
      </span>
      {shots !== null ? <span className="hidden w-24 shrink-0 text-right text-muted-foreground sm:inline">{shots}</span> : null}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href as Route} className="type-label flex min-h-10 items-center gap-3 rounded-sm px-2 py-2 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring">
          {body}
          <span aria-hidden className="text-muted-foreground">→</span>
        </Link>
      ) : (
        <div className="type-label flex items-center gap-3 px-2 py-2">{body}</div>
      )}
    </li>
  );
}

function Figures({ e }: { e: Evidence }) {
  const rule = e.kind === "rule";
  const weaker = e.lowSample === "subject" ? (rule ? "Missed" : "With the mistake") : rule ? "Kept" : "Clean graded";
  const weakerCount = e.lowSample === "subject" ? e.subject.withR : (e.baseline?.withR ?? 0);
  return (
    <dl className="type-label grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
      <dt className="text-muted-foreground">{rule ? "Missed" : "With the mistake"}</dt>
      <dd className="tabular-nums">
        {trades(e.subject.withR)} with R · avg {avg(e.subject.avgR)} · net {signedR(e.subject.netR)}
      </dd>
      <dt className="text-muted-foreground">{rule ? "Kept" : "Clean graded"}</dt>
      <dd className="tabular-nums">{e.baseline ? `${trades(e.baseline.withR)} with R · avg ${avg(e.baseline.avgR)} (the baseline)` : "None, so there is no baseline and no cost"}</dd>
      {e.noR ? (
        <>
          <dt className="text-muted-foreground">Not counted</dt>
          <dd className="tabular-nums">{trades(e.noR)} with no R (No stop), listed below</dd>
        </>
      ) : null}
      {e.lowSample ? (
        <>
          <dt className="text-muted-foreground">Smaller side</dt>
          <dd className="tabular-nums">
            {weaker} has {trades(weakerCount)} with R
          </dd>
        </>
      ) : null}
    </dl>
  );
}

/**
 * The Evidence sheet: opens when the URL's `evidence=` matches what the page resolved. Esc, ✕ or the
 * backdrop clear it from the URL and hand focus back to the figure. A bottom sheet below `md`.
 */
export function EvidenceSheet({ view }: { view: EvidenceView | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [closed, setClosed] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const current = search.get("evidence");
  // Closed here until the URL catches up; once it no longer names this figure, the same figure can open again.
  if (closed !== null && current !== closed) setClosed(null);
  const open = !!view && current === view.param && closed !== view.param;
  const close = () => {
    if (!view) return;
    setClosed(view.param);
    setAll(false);
    router.replace(withEvidence(pathname, window.location.search, null) as never, { scroll: false });
  };
  if (!view) return null;
  const e = view.evidence;
  const rows = all ? e.rows : e.rows.slice(0, FIRST);
  // From unrounded averages, so the shown parts can differ from the result by 0.01R.
  const formula = e.kind === "rule" ? "(missed avg − kept avg) × missed trades with R" : "net with the mistake − clean avg × its trades with R";
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <SheetContent
        aria-labelledby="evidence-title"
        initialFocus={() => document.getElementById("evidence-title")}
        finalFocus={() => document.querySelector<HTMLElement>(costButtonSelector(view.param)) ?? true}
        className="max-w-[min(560px,100vw)] max-md:inset-x-0 max-md:top-auto max-md:max-h-[85vh] max-md:max-w-none max-md:rounded-t-panel max-md:border-l-0 max-md:border-t max-md:data-open:slide-in-from-bottom max-md:data-closed:slide-out-to-bottom"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-border bg-background px-6 py-4">
          <div className="min-w-0">
            <h2 id="evidence-title" tabIndex={-1} className="type-card-title outline-none">
              Evidence · {view.name}
            </h2>
            <p className="type-label text-muted-foreground">{view.context}</p>
          </div>
          <SheetClose render={<Button type="button" variant="ghost" size="sm" aria-label="Close evidence" className="max-md:size-10" />}>✕</SheetClose>
        </div>
        <div className="flex flex-col gap-6 px-6 py-5">
          <section aria-label="Cost" className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="type-label text-muted-foreground">{e.kind === "rule" ? "Rule cost" : "Difference vs clean"}</span>
                <span className={cn("type-figure font-semibold tabular-nums", e.costR !== null && e.costR < 0 && !e.lowSample ? "text-terracotta" : "text-muted-foreground")}>{e.costR === null ? "—" : signedR(e.costR)}</span>
                {e.lowSample ? <LowSamplePill text="One side has fewer than 10 trades with R, so this figure is greyed." /> : null}
              </p>
              <p className="type-label text-muted-foreground">{formula}</p>
            </div>
            <Figures e={e} />
          </section>

          {e.overlap.length ? (
            <section aria-labelledby="evidence-overlap" className="flex flex-col gap-2">
              <h3 id="evidence-overlap" className="type-label font-medium">
                {e.rows.length === 1 ? "Also on this trade" : `Also on these ${e.rows.length} trades`} <span className="font-normal text-muted-foreground">(counts only, not added to this cost)</span>
              </h3>
              <ul className="flex flex-wrap gap-2">
                {e.overlap.map((o) => (
                  <li key={`${o.kind}:${o.id}`} className={cn("type-label rounded-sm px-2 py-0.5", o.kind === "mistake" ? "chip-warn" : "border border-border bg-raised")}>
                    {o.kind === "rule" ? `“${o.label.replace(/\.$/, "")}” missed` : o.label} · <span className="tabular-nums">{o.count}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="evidence-trades" className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="evidence-trades" className="type-label font-medium">
                The trades <span className="font-normal text-muted-foreground">· newest first</span>
              </h3>
              <Link href={view.tradesHref as Route} className="type-label text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                Open in Trades →
              </Link>
            </div>
            {rows.length ? (
              <ul className="-mx-2 flex flex-col divide-y divide-border">
                {rows.map((r) => (
                  <Row key={r.id} row={r} href={view.tradeHref[r.id]} screenshots={view.screenshots ? (view.screenshots[r.id] ?? 0) : undefined} />
                ))}
              </ul>
            ) : (
              <p className="type-label text-muted-foreground">No trades in this view.</p>
            )}
            {!all && e.rows.length > FIRST ? (
              <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setAll(true)}>
                Show all {e.rows.length}
              </Button>
            ) : null}
          </section>

          <p className="type-label border-t border-border pt-3 text-muted-foreground">
            Read from: {view.scope}
            {view.scopeNote ? ` · ${view.scopeNote}` : ""}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
