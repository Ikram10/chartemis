"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useId, useState, type ReactNode } from "react";
import { CumulativeRChart } from "@/components/charts/cumulative-r-chart";
import { isSmallSample } from "@/components/sample-size";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatR, roundTo } from "@/lib/format";
import { CONDITIONS, type CustomStatsView, type PivotView, type ToolFigures, type WhatIfView } from "@/lib/reports/tools";
import { cn } from "@/lib/utils";
import { pct, ratio, SignedRText } from "./stat-parts";

/** Replaces the tool's own params in the URL (the header's filters and dates stay). */
function useSetParams(names: readonly string[]) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  return (set: Record<string, string | readonly string[] | null>) => {
    const p = new URLSearchParams(search.toString());
    for (const n of names) p.delete(n);
    for (const [k, v] of Object.entries(set)) {
      if (v === null) continue;
      for (const x of typeof v === "string" ? [v] : v) p.append(k, x);
    }
    const q = p.toString();
    router.replace(`${pathname}${q ? `?${q}` : ""}` as Route, { scroll: false });
  };
}

function Controls({ children, label }: { children: ReactNode; label: string }) {
  return (
    <section aria-label={label} className="card-surface flex flex-wrap items-end gap-4 p-5 print:hidden">
      {children}
    </section>
  );
}

function Labelled({ label, children, htmlFor }: { label: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="type-label text-muted-foreground">
        {label}
      </label>
      {children}
    </div>
  );
}

const ROWS: readonly { readonly key: keyof ToolFigures; readonly label: string; readonly kind: "count" | "r" | "pct" | "ratio" }[] = [
  { key: "trades", label: "Trades", kind: "count" },
  { key: "netR", label: "Net R", kind: "r" },
  { key: "winRatePct", label: "Win %", kind: "pct" },
  { key: "profitFactor", label: "Profit factor", kind: "ratio" },
  { key: "expectancyR", label: "Expectancy", kind: "r" },
  { key: "avgWinR", label: "Average win", kind: "r" },
  { key: "avgLossR", label: "Average loss", kind: "r" },
  { key: "maxConsecutiveLosses", label: "Most losses in a row", kind: "count" },
];

function Value({ v, kind, muted }: { v: number | null; kind: (typeof ROWS)[number]["kind"]; muted?: boolean }) {
  if (kind === "r") return <SignedRText value={v} bySign muted={muted} />;
  const text = v === null ? "—" : kind === "pct" ? pct(v) : kind === "ratio" ? ratio(v) : String(v);
  return <span className={cn("tabular-nums", muted && "text-muted-foreground")}>{text}</span>;
}

/** Two sets side by side (What-If's real and hypothetical, custom stats' matching and the rest), with the difference. */
function SideBySide({ a, b, labels, difference = true }: { a: ToolFigures; b: ToolFigures; labels: readonly [string, string]; difference?: boolean }) {
  return (
    <Table className="text-[13px]" scrollLabel="Figures side by side">
      <TableHeader>
        <TableRow>
          <TableHead className="type-micro text-muted-foreground">Figure (R, net)</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">{labels[0]}</TableHead>
          <TableHead className="type-micro text-right text-muted-foreground">{labels[1]}</TableHead>
          {difference ? <TableHead className="type-micro text-right text-muted-foreground">Difference</TableHead> : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map((row) => {
          const x = a[row.key];
          const y = b[row.key];
          const d = x !== null && y !== null ? y - x : null;
          return (
            <TableRow key={row.key} className="h-10">
              <TableCell>{row.label}</TableCell>
              <TableCell className="text-right">
                <Value v={x} kind={row.kind} muted={isSmallSample(a.trades)} />
              </TableCell>
              <TableCell className="text-right">
                <Value v={y} kind={row.kind} muted={isSmallSample(b.trades)} />
              </TableCell>
              {difference ? (
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {d === null ? "—" : row.kind === "r" ? formatR(d) : row.kind === "pct" ? `${d > 0 ? "+" : ""}${Math.round(d)} pts` : row.kind === "ratio" ? `${d > 0 ? "+" : ""}${roundTo(d, 2).toFixed(2)}` : `${d > 0 ? "+" : ""}${d}`}
                </TableCell>
              ) : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/* --------------------------------------------------------------------- What-If --------------------------------------------------------------------- */

export function WhatIfReport({ view }: { view: WhatIfView }) {
  const set = useSetParams(["target", "skip", "disc_skip", "cutoff"]);
  const id = useId();
  const [target, setTarget] = useState(view.controls.targetR === null ? "" : String(view.controls.targetR));
  const [cutoff, setCutoff] = useState(view.controls.cutoff ?? "");
  const apply = (over: Partial<{ target: string; cutoff: string; skip: readonly string[]; disc: boolean }> = {}) =>
    set({
      target: (over.target ?? target).trim() || null,
      cutoff: (over.cutoff ?? cutoff) || null,
      skip: over.skip ?? view.controls.skip,
      disc_skip: (over.disc ?? view.controls.skipDiscretionary) ? "yes" : null,
    });
  const toggleSkip = (m: string, on: boolean) => apply({ skip: on ? [...view.controls.skip, m] : view.controls.skip.filter((x) => x !== m) });
  const v = view;
  return (
    <div className="flex flex-col gap-6">
      <p role="note" className="type-label rounded-md bg-raised px-3 py-2 text-muted-foreground">
        Hypothetical: your trades aren&apos;t changed. Figures in R, after costs.
      </p>
      <Controls label="What-If controls">
        <Labelled label="Target (R, before costs)" htmlFor={`${id}-target`}>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <Input id={`${id}-target`} inputMode="decimal" placeholder="e.g. 2" value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 w-24" />
            <Button type="submit" variant="secondary">
              Apply
            </Button>
          </form>
        </Labelled>
        <Labelled label="No new trades from (your time)" htmlFor={`${id}-cutoff`}>
          <Input id={`${id}-cutoff`} type="time" value={cutoff} onChange={(e) => (setCutoff(e.target.value), apply({ cutoff: e.target.value }))} className="h-9 w-32" />
        </Labelled>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="type-label text-muted-foreground">Leave out</legend>
          <div className="flex flex-wrap gap-3">
            {v.models.map((m) => (
              <label key={m.id} className="type-body inline-flex items-center gap-2">
                <Checkbox checked={v.controls.skip.includes(m.id)} onCheckedChange={(on) => toggleSkip(m.id, on === true)} />
                {m.name}
              </label>
            ))}
            <label className="type-body inline-flex items-center gap-2">
              <Checkbox checked={v.controls.skipDiscretionary} onCheckedChange={(on) => apply({ disc: on === true })} />
              Discretionary trades
            </label>
          </div>
        </fieldset>
        {!v.idle ? (
          <Button variant="ghost" onClick={() => (setTarget(""), setCutoff(""), set({}))}>
            Clear
          </Button>
        ) : null}
      </Controls>
      <section aria-labelledby="what-if-figures" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="what-if-figures" className="type-card-title">
          Your trades and the What-If
        </h2>
        <SideBySide a={v.real} b={v.hypothetical} labels={["Your trades", "What-If"]} />
        <p className="type-label text-muted-foreground" role="status">
          {v.idle
            ? "Set a target, leave out models or add a cut-off to see the difference."
            : [
                v.changed.capped ? `${v.changed.capped} capped at the target` : null,
                v.changed.raised ? `${v.changed.raised} raised to it (typed MFE)` : null,
                v.unchanged.noEvidence ? `${v.unchanged.noEvidence} left as they were: nothing shows the target was reached` : null,
                v.unchanged.noR ? `${v.unchanged.noR} with no R left as they were` : null,
                v.leftOut.model ? `${v.leftOut.model} left out by model` : null,
                v.leftOut.cutoff ? `${v.leftOut.cutoff} opened after the cut-off left out` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "No trade changes."}
        </p>
      </section>
      <div className="grid gap-6 xl:grid-cols-2">
        <section aria-labelledby="what-if-real" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="what-if-real" className="type-card-title">
            Your trades, cumulative R
          </h2>
          <CumulativeRChart data={v.curves.real} className="h-56" />
        </section>
        <section aria-labelledby="what-if-hyp" className="card-surface flex flex-col gap-3 p-5">
          <h2 id="what-if-hyp" className="type-card-title">
            What-If, cumulative R
          </h2>
          <CumulativeRChart data={v.curves.hypothetical} className="h-56" />
        </section>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- Pivot ---------------------------------------------------------------------- */

function cellText(v: number | null, metric: PivotView["metric"]) {
  if (v === null) return "—";
  if (metric === "netR" || metric === "expectancy") return formatR(v);
  if (metric === "winRate") return pct(v);
  if (metric === "profitFactor") return ratio(v);
  return String(v);
}

function Picker({ label, value, items, onChange }: { label: string; value: string; items: readonly { id: string; label: string }[]; onChange: (v: string) => void }) {
  const list = items.map((i) => ({ value: i.id, label: i.label }));
  return (
    <Labelled label={label}>
      <Select items={list} value={value} onValueChange={(v) => v && onChange(v)}>
        <SelectTrigger aria-label={label} className="h-9 w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {list.map((i) => (
            <SelectItem key={i.value} value={i.value}>
              {i.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Labelled>
  );
}

export function PivotReport({ view }: { view: PivotView }) {
  const set = useSetParams(["rows", "cols", "metric"]);
  const apply = (over: Partial<{ rows: string; cols: string; metric: string }>) => set({ rows: over.rows ?? view.rows, cols: over.cols ?? view.cols, metric: over.metric ?? view.metric });
  const g = view.grid;
  const rowLabel = view.dimensions.find((d) => d.id === view.rows)?.label ?? "";
  const colLabel = view.dimensions.find((d) => d.id === view.cols)?.label ?? "";
  const cell = (c: { trades: number; value: number | null }, strong = false) => (
    <TableCell className={cn("text-right tabular-nums", isSmallSample(c.trades) && "text-muted-foreground", strong && "font-medium")}>
      {c.trades ? (
        <span className="inline-flex flex-col items-end">
          <span>{cellText(c.value, view.metric)}</span>
          <span className="type-micro text-muted-foreground">{c.trades}</span>
        </span>
      ) : (
        <span className="text-muted-foreground">·</span>
      )}
    </TableCell>
  );
  return (
    <div className="flex flex-col gap-6">
      <Controls label="Pivot grid controls">
        <Picker label="Rows" value={view.rows} items={view.dimensions} onChange={(v) => apply({ rows: v })} />
        <Picker label="Columns" value={view.cols} items={view.dimensions} onChange={(v) => apply({ cols: v })} />
        <Picker label="Figure" value={view.metric} items={view.metrics} onChange={(v) => apply({ metric: v })} />
      </Controls>
      <section aria-labelledby="pivot-grid" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="pivot-grid" className="type-card-title">
          {view.metrics.find((m) => m.id === view.metric)?.label} by {rowLabel.toLowerCase()} and {colLabel.toLowerCase()}
        </h2>
        <p className="type-label text-muted-foreground">Each cell shows its trade count under the figure; under 10 trades it is greyed. A trade with several tags counts once per tag.</p>
        {g.rows.length ? (
          <Table className="text-[13px]" scrollLabel="Pivot grid">
            <TableHeader>
              <TableRow>
                <TableHead className="type-micro text-muted-foreground">
                  {rowLabel} \ {colLabel}
                </TableHead>
                {g.cols.map((c) => (
                  <TableHead key={c} className="type-micro text-right text-muted-foreground">
                    {c}
                  </TableHead>
                ))}
                <TableHead className="type-micro text-right text-muted-foreground">All</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {g.rows.map((r, i) => (
                <TableRow key={r}>
                  <TableCell className="font-medium">{r}</TableCell>
                  {g.cells[i]!.map((c, j) => (
                    <Fragment key={g.cols[j]}>{cell(c)}</Fragment>
                  ))}
                  {cell(g.rowTotals[i]!, true)}
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-medium">All</TableCell>
                {g.colTotals.map((c, j) => (
                  <Fragment key={g.cols[j]}>{cell(c, true)}</Fragment>
                ))}
                {cell(g.total, true)}
              </TableRow>
            </TableBody>
          </Table>
        ) : (
          <p className="type-body text-muted-foreground">No trades in this view.</p>
        )}
      </section>
    </div>
  );
}


/* ------------------------------------------------------------------ Custom stats ------------------------------------------------------------------ */

export function CustomStatsReport({ view, tradeHref }: { view: CustomStatsView; tradeHref: (id: string) => string }) {
  const set = useSetParams(["cond", "n"]);
  const id = useId();
  const def = CONDITIONS.find((c) => c.id === view.condition.kind)!;
  const n = "n" in view.condition ? view.condition.n : null;
  const name = def.n && n !== null ? `${def.label}: ${n}` : def.label;
  return (
    <div className="flex flex-col gap-6">
      <Controls label="Custom stats controls">
        <Picker label="Trades" value={def.id} items={CONDITIONS.map((c) => ({ id: c.id, label: c.label }))} onChange={(v) => set({ cond: v, n: CONDITIONS.find((c) => c.id === v)?.n ? String(CONDITIONS.find((c) => c.id === v)!.n!.default) : null })} />
        {def.n ? (
          <Labelled label={def.n.label} htmlFor={`${id}-n`}>
            <Input id={`${id}-n`} type="number" min={def.n.min} max={def.n.max} value={n ?? def.n.default} onChange={(e) => set({ cond: def.id, n: e.target.value })} className="h-9 w-24" />
          </Labelled>
        ) : null}
        <p className="type-label max-w-[60ch] text-muted-foreground">Each account is its own sequence, in the order trades opened. A breakeven or a trade with no R doesn&apos;t break a run.</p>
      </Controls>
      <section aria-labelledby="custom-figures" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="custom-figures" className="type-card-title">
          {name}
        </h2>
        <SideBySide a={view.rest} b={view.matching} labels={["All other trades", "These trades"]} />
      </section>
      <section aria-labelledby="custom-trades" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="custom-trades" className="type-card-title">
          The trades ({view.trades.length})
        </h2>
        {view.trades.length ? (
          <ul className="flex flex-col gap-1.5">
            {view.trades.slice(0, 100).map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 text-sm">
                <Link href={tradeHref(t.id) as Route} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  {t.day} · {t.symbol} {t.direction}
                </Link>
                <SignedRText value={t.r} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body text-muted-foreground">No trade meets this.</p>
        )}
        {view.trades.length > 100 ? <p className="type-label text-muted-foreground">The newest 100 are listed.</p> : null}
      </section>
    </div>
  );
}
