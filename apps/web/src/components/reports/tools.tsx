"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useId, useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Info } from "lucide-react";
import { chartTheme, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { unitFor } from "@/lib/view-mode";
import { isSmallSample } from "@/components/sample-size";
import { InfoTip } from "@/components/info-tip";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dayLabel } from "@/lib/dashboard/figures";
import { formatR, roundTo, pairLabel } from "@/lib/format";
import { CONDITIONS, type CustomStatsView, type PairPoint, type PivotView, type ToolFigures, type WhatIfView } from "@/lib/reports/tools";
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

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const MINUS = "−";
const signed = (v: number, text: string) => `${v > 0 ? "+" : v < 0 ? MINUS : ""}${text}`;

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
  { key: "winRatePct", label: "Win rate", kind: "pct" },
  { key: "profitFactor", label: "Profit factor", kind: "ratio" },
  { key: "expectancyR", label: "Expectancy", kind: "r" },
  { key: "avgWinR", label: "Average win", kind: "r" },
  { key: "avgLossR", label: "Average loss", kind: "r" },
  { key: "maxConsecutiveLosses", label: "Most losses in a row", kind: "count" },
];

/** Why a figure is empty: no wins, no losses, or no trade with an R. */
function reasonOf(key: keyof ToolFigures, f: ToolFigures): string {
  if (!f.withR) return "no trades with R";
  if (key === "avgWinR") return "no wins";
  if (key === "avgLossR" || key === "profitFactor") return "no losses";
  return "no trades with R";
}

function Value({ v, kind, muted, reason, plain }: { v: number | null; kind: (typeof ROWS)[number]["kind"]; muted?: boolean; reason: string; plain?: boolean }) {
  if (v === null) return <span className="type-label text-muted-foreground">— {reason}</span>;
  // The hypothetical column is never coloured as a result: it didn't happen.
  if (kind === "r" && !plain) return <SignedRText value={v} bySign muted={muted} />;
  const text = kind === "r" ? formatR(v) : kind === "pct" ? pct(v) : kind === "ratio" ? ratio(v) : String(v);
  return <span className={cn("tabular-nums", muted && "text-muted-foreground")}>{text}</span>;
}

/** Two sets side by side (What-If's real and hypothetical, custom stats' matching and the rest), with the difference. */
function SideBySide({ a, b, labels, difference = true, hypothetical = false }: { a: ToolFigures; b: ToolFigures; labels: readonly [string, string]; difference?: boolean; hypothetical?: boolean }) {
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
                <Value v={x} kind={row.kind} muted={isSmallSample(a.trades)} reason={reasonOf(row.key, a)} />
              </TableCell>
              <TableCell className={cn("text-right", hypothetical && "italic")}>
                <Value v={y} kind={row.kind} muted={isSmallSample(b.trades)} reason={reasonOf(row.key, b)} plain={hypothetical} />
              </TableCell>
              {difference ? (
                <TableCell className="text-right tabular-nums text-muted-foreground">
                  {d === null ? "—" : row.kind === "r" ? formatR(d) : row.kind === "pct" ? signed(Math.round(d), `${Math.abs(Math.round(d))} pts`) : row.kind === "ratio" ? signed(roundTo(d, 2), Math.abs(roundTo(d, 2)).toFixed(2)) : signed(d, String(Math.abs(d)))}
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
  const [targetError, setTargetError] = useState<string | null>(null);
  const [cutoff, setCutoff] = useState(view.controls.cutoff ?? "");
  // A checkbox or the cut-off applies only itself: a typed target waits for Apply (ui-reviewer).
  const applied = view.controls.targetR === null ? "" : String(view.controls.targetR);
  const apply = (over: Partial<{ target: string; cutoff: string; skip: readonly string[]; disc: boolean }> = {}) =>
    set({
      target: (over.target ?? applied).trim() || null,
      cutoff: (over.cutoff ?? cutoff) || null,
      skip: over.skip ?? view.controls.skip,
      disc_skip: (over.disc ?? view.controls.skipDiscretionary) ? "yes" : null,
    });
  const toggleSkip = (m: string, on: boolean) => apply({ skip: on ? [...view.controls.skip, m] : view.controls.skip.filter((x) => x !== m) });
  const v = view;
  return (
    <div className="flex flex-col gap-6">
      <p role="note" className="type-label inline-flex items-center gap-2 self-start rounded-md bg-raised px-3 py-2 text-foreground">
        <Info aria-hidden strokeWidth={1.5} className="size-4 text-moonlight" /> Hypothetical: your trades aren&apos;t changed. Figures in R, after costs.
      </p>
      <Controls label="What-If controls">
        <Labelled label="Target (R, before costs)" htmlFor={`${id}-target`}>
          <form
            className="flex flex-col gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              const raw = target.trim();
              if (raw !== "") {
                const n = Number(raw);
                if (!Number.isFinite(n) || n <= 0) {
                  setTargetError("Enter a positive R target, e.g. 2.");
                  return;
                }
              }
              setTargetError(null);
              apply({ target: raw });
            }}
          >
            <div className="flex gap-2">
              <Input
                id={`${id}-target`}
                inputMode="decimal"
                placeholder="e.g. 2"
                value={target}
                aria-invalid={targetError ? true : undefined}
                aria-describedby={targetError ? `${id}-target-error` : undefined}
                onChange={(e) => {
                  setTarget(e.target.value);
                  if (targetError) setTargetError(null);
                }}
                className="h-9 w-24"
              />
              <Button type="submit" variant="secondary">
                Apply
              </Button>
            </div>
            {targetError ? (
              <p id={`${id}-target-error`} role="alert" className="type-label text-warn">
                {targetError}
              </p>
            ) : null}
          </form>
        </Labelled>
        <Labelled label="No new trades from (your time)" htmlFor={`${id}-cutoff`}>
          <Input id={`${id}-cutoff`} type="time" value={cutoff} onChange={(e) => (setCutoff(e.target.value), apply({ cutoff: e.target.value }))} className="h-9 w-32" />
        </Labelled>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="type-label text-muted-foreground">Leave out</legend>
          <div className="flex flex-wrap gap-3">
            {v.models.map((m) => (
              <label key={m.id} className="type-body inline-flex pointer-coarse:min-h-11 items-center gap-2">
                <Checkbox checked={v.controls.skip.includes(m.id)} onCheckedChange={(on) => toggleSkip(m.id, on === true)} />
                {m.name}
              </label>
            ))}
            <label className="type-body inline-flex pointer-coarse:min-h-11 items-center gap-2">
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
      <section aria-labelledby="what-if-figures" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="what-if-figures" className="type-label text-muted-foreground">
            What-If net R (hypothetical)
          </h2>
          <p className="type-kpi-hero tabular-nums">{v.hypothetical.netR === null ? "—" : formatR(v.hypothetical.netR)}</p>
          <p className="type-label text-muted-foreground">
            {v.idle || v.real.netR === null || v.hypothetical.netR === null ? "Same as your trades" : `${formatR(v.hypothetical.netR - v.real.netR)} against your trades (${formatR(v.real.netR)})`}
          </p>
        </div>
        <SideBySide a={v.real} b={v.hypothetical} labels={["Your trades", "What-If (hypothetical)"]} hypothetical />
        <p className="type-label text-muted-foreground" role="status">
          {v.idle
            ? "Set a target, leave out models or add a cut-off to see the difference."
            : [
                v.changed.capped ? `${v.changed.capped} capped at the target` : null,
                v.changed.raised ? `${v.changed.raised} raised to it (typed MFE)` : null,
                v.atTarget ? `${v.atTarget} closed at the target already` : null,
                v.unchanged.noEvidence ? `${v.unchanged.noEvidence} left as they were: nothing shows the target was reached` : null,
                v.unchanged.noR ? `${v.unchanged.noR} with no R left as they were` : null,
                v.leftOut.model ? `${v.leftOut.model} left out by model` : null,
                v.leftOut.cutoff ? `${v.leftOut.cutoff} opened at or after ${v.controls.cutoff} left out` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "No trade changes."}
        </p>
      </section>
      <PairChart data={v.curve} />
    </div>
  );
}

/** Your trades and the What-If on one R axis: yours the gold line, the What-If dashed (hypothetical). */
function PairChart({ data }: { data: readonly PairPoint[] }) {
  const unit = unitFor("r");
  const yAxis = axisFor(unit, data.flatMap((d) => [d.real, d.hypothetical]));
  return (
    <section aria-labelledby="what-if-chart" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="what-if-chart" className="type-card-title">
        Cumulative R
      </h2>
      <div className="h-[260px]" role="img" aria-label="Cumulative net R: your trades against the What-If (hypothetical)">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={[...data]} margin={chartTheme.margin}>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={16} />
            <YAxis width={56} interval={0} tickLine={false} axisLine={false} tick={tick} domain={yAxis.domain} ticks={yAxis.ticks} tickFormatter={(x: number) => unit.tick(x, stepOf(yAxis.ticks))} />
            <ReferenceLine y={0} stroke={colors.cursor} />
            <Tooltip
              cursor={{ stroke: colors.cursor }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as PairPoint | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">{p.label}</p>
                    <p className="type-label tabular-nums">Your trades: {formatR(p.real)}</p>
                    <p className="type-label tabular-nums">What-If: {formatR(p.hypothetical)}</p>
                  </div>
                );
              }}
            />
            <Line type="linear" dataKey="real" stroke={colors.cumulative} strokeWidth={chartTheme.line.strokeWidth} dot={false} isAnimationActive={false} />
            <Line type="linear" dataKey="hypothetical" stroke={colors.info} strokeWidth={chartTheme.line.strokeWidth} strokeDasharray="6 4" dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="type-label flex justify-center gap-5 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: colors.cumulative }} /> Your trades
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: colors.info }} /> What-If (hypothetical)
        </li>
      </ul>
    </section>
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

function Picker({ label, value, items, onChange, wide = false }: { label: string; value: string; items: readonly { id: string; label: string }[]; onChange: (v: string) => void; wide?: boolean }) {
  const list = items.map((i) => ({ value: i.id, label: i.label }));
  const id = useId();
  return (
    <Labelled label={label} htmlFor={id}>
      <Select items={list} value={value} onValueChange={(v) => v && onChange(v)}>
        <SelectTrigger id={id} aria-label={label} className={cn("h-9", wide ? "w-64" : "w-48")}>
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
          {(view.metric === "netR" || view.metric === "expectancy") && c.value !== null ? <SignedRText value={c.value} bySign muted={isSmallSample(c.trades)} /> : <span>{cellText(c.value, view.metric)}</span>}
          <span className="type-micro text-muted-foreground">{c.trades}</span>
        </span>
      ) : (
        <span className="text-muted-foreground" aria-label="No trades">
          —
        </span>
      )}
    </TableCell>
  );
  return (
    <div className="flex flex-col gap-6">
      <Controls label="Pivot grid controls">
        <Picker label="Rows" value={view.rows} items={view.dimensions} onChange={(v) => apply(v === view.cols ? { rows: v, cols: view.rows } : { rows: v })} />
        <Picker label="Columns" value={view.cols} items={view.dimensions} onChange={(v) => apply(v === view.rows ? { cols: v, rows: view.cols } : { cols: v })} />
        <Picker label="Figure" value={view.metric} items={view.metrics} onChange={(v) => apply({ metric: v })} />
      </Controls>
      <section aria-labelledby="pivot-grid" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="pivot-grid" className="type-card-title">
          {view.metrics.find((m) => m.id === view.metric)?.label} by {rowLabel.toLowerCase()} and {colLabel.toLowerCase()}
        </h2>
        <p className="type-label text-muted-foreground">Each cell shows its trade count under the figure. A trade with several tags counts once per tag. <InfoTip label="About greyed cells" text="A cell from fewer than 10 trades is greyed." /></p>
        {g.rows.length ? (
          <Table className="text-[13px]" scrollLabel="Pivot grid">
            <TableHeader>
              <TableRow>
                <TableHead className="type-micro text-muted-foreground">{rowLabel}</TableHead>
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

export function CustomStatsReport({ view }: { view: CustomStatsView }) {
  const set = useSetParams(["cond", "n"]);
  const id = useId();
  const def = CONDITIONS.find((c) => c.id === view.condition.kind)!;
  const n = "n" in view.condition ? view.condition.n : null;
  const name = def.n && n !== null ? `${def.label}: ${n}` : def.label;
  return (
    <div className="flex flex-col gap-6">
      <Controls label="Custom stats controls">
        <Picker wide label="Trades" value={def.id} items={CONDITIONS.map((c) => ({ id: c.id, label: c.label }))} onChange={(v) => set({ cond: v, n: CONDITIONS.find((c) => c.id === v)?.n ? String(CONDITIONS.find((c) => c.id === v)!.n!.default) : null })} />
        {def.n ? (
          <Labelled label={def.n.label} htmlFor={`${id}-n`}>
            <Input
              id={`${id}-n`}
              type="number"
              min={def.n.min}
              max={def.n.max}
              defaultValue={n ?? def.n.default}
              key={`${def.id}-${n}`}
              onBlur={(e) => set({ cond: def.id, n: String(Math.min(def.n!.max, Math.max(def.n!.min, Math.round(Number(e.target.value) || def.n!.default)))) })}
              onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
              className="h-9 w-24"
            />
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
                <Link href={t.href as Route} className="rounded-sm underline decoration-border underline-offset-4 outline-none pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring">
                  {dayLabel(t.day)} · {pairLabel(t.symbol)} {t.direction}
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
