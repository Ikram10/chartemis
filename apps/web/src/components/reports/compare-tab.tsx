"use client";

import type { Route } from "next";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { chartTheme, stepOf } from "@/components/charts/chart-theme";
import { axisFor } from "@/components/charts/series-charts";
import { FilterPanel } from "@/components/filter-panel";
import { panelCategories, useDraft } from "@/components/filters/live-filter-bar";
import { isSmallSample, LowSamplePill } from "@/components/sample-size";
import { ColumnGlyph } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { chipLabel, keysFromParams, paramsFromKeys, RANGE_PRESETS, type SpecCategory } from "@/lib/analytics/filter-params";
import { COMPARE_GROUPS, withGroupParams, withoutGroups, type CompareGroupId, type RepCompareSide } from "@/lib/reports/compare";
import type { RepAmount } from "@/lib/reports/figures";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";
import { unitFor } from "@/lib/view-mode";
import { AmountText, pct, PlainText, ratio, shownValue, SignedRText, useShownAmountMode } from "./stat-parts";

const { colors, axis } = chartTheme;
const tick = { fill: colors.axis, fontSize: axis.fontSize };
const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
const diff = (x: RepAmount, y: RepAmount): RepAmount => ({ r: x.r !== null && y.r !== null ? x.r - y.r : null, usd: x.usd - y.usd, pips: x.pips - y.pips });

const RANGES = [...RANGE_PRESETS.map((p) => ({ value: p.id as string, label: p.label })), { value: "custom", label: "Custom" }];

/** One group's draft: its filter keys (the panel's) and its date range. */
interface GroupDraft {
  readonly keys: readonly string[];
  readonly range: string;
  readonly from: string;
  readonly to: string;
}

function draftOf(query: string, spec: readonly SpecCategory[]): GroupDraft {
  const p = new URLSearchParams(query);
  return { keys: keysFromParams(p, spec), range: p.get("range") ?? "all", from: p.get("from") ?? "", to: p.get("to") ?? "" };
}

function paramsOf(d: GroupDraft, spec: readonly SpecCategory[]): URLSearchParams {
  const p = paramsFromKeys(d.keys, spec);
  if (d.range === "custom") {
    if (d.from || d.to) {
      p.set("range", "custom");
      if (d.from) p.set("from", d.from);
      if (d.to) p.set("to", d.to);
    }
  } else if (d.range !== "all") p.set("range", d.range);
  return p;
}

/** One group: its filters (the Filters panel) and its date range, as a draft until Generate report. */
function GroupCard({ title, spec, draft, onChange }: { title: string; spec: readonly SpecCategory[]; draft: GroupDraft; onChange: (d: GroupDraft) => void }) {
  const [open, setOpen] = useState(false);
  const panel = useDraft(draft.keys);
  const categories = useMemo(() => panelCategories(spec), [spec]);
  const id = title.replace(/\W+/g, "-").toLowerCase();
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-4 p-5">
      <h2 id={id} className="type-card-title">
        {title}
      </h2>
      <div className="flex flex-col gap-1.5">
        <p className="type-label text-muted-foreground">Filters</p>
        <div className="flex flex-wrap items-center gap-2">
          <Popover
            open={open}
            onOpenChange={(o) => {
              if (o) panel.reset(draft.keys);
              setOpen(o);
            }}
          >
            <PopoverTrigger render={<Button variant="secondary" />}>
              <SlidersHorizontal aria-hidden strokeWidth={1.5} />
              {draft.keys.length ? `${draft.keys.length} ${draft.keys.length === 1 ? "filter" : "filters"}` : "Any trade"}
              <ChevronDown aria-hidden strokeWidth={1.5} />
            </PopoverTrigger>
            <PopoverContent align="start" collisionPadding={16} className="w-[680px] max-w-[calc(100vw-2rem)] p-0">
              <FilterPanel
                categories={categories}
                selection={panel}
                onClose={() => setOpen(false)}
                onApply={() => {
                  onChange({ ...draft, keys: panel.selected });
                  setOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
          {draft.keys.length ? (
            <ul className="flex flex-wrap gap-1.5" aria-label={`${title} filters`}>
              {draft.keys.map((k) => {
                const label = chipLabel(k, spec);
                return (
                  <li key={k}>
                    <span className="type-label inline-flex h-7 items-center gap-1 rounded-sm bg-raised pr-1 pl-2.5">
                      {label}
                      <Button variant="ghost" size="icon-xs" aria-label={`Remove ${label} from ${title}`} onClick={() => onChange({ ...draft, keys: draft.keys.filter((x) => x !== k) })}>
                        <X aria-hidden strokeWidth={1.5} />
                      </Button>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <p className="type-label text-muted-foreground" id={`${id}-range`}>
          Date range
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-labelledby={`${id}-range`}>
          <Select items={RANGES} value={draft.range} onValueChange={(v) => v && onChange({ ...draft, range: v })}>
            <SelectTrigger aria-label={`${title} date range`} className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGES.map((r) => (
                <SelectItem key={r.value} value={r.value}>
                  {r.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {draft.range === "custom" ? (
            <>
              <Input type="date" aria-label={`${title} start date`} value={draft.from} max={draft.to || undefined} onChange={(e) => onChange({ ...draft, from: e.target.value })} className="h-9 w-40" />
              <Input type="date" aria-label={`${title} end date`} value={draft.to} min={draft.from || undefined} onChange={(e) => onChange({ ...draft, to: e.target.value })} className="h-9 w-40" />
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** One comparison row: both groups and the difference (#1 − #2); figures under ~10 trades are greyed. */
function Row({ label, a, b, diff: d, smallA, smallB }: { label: string; a: ReactNode; b: ReactNode; diff: ReactNode; smallA: boolean; smallB: boolean }) {
  return (
    <TableRow className="h-10">
      <TableCell className="text-muted-foreground">{label}</TableCell>
      <TableCell className={cn("text-right", smallA && "text-muted-foreground")}>{a}</TableCell>
      <TableCell className={cn("text-right", smallB && "text-muted-foreground")}>{b}</TableCell>
      <TableCell className="text-right text-muted-foreground">{d}</TableCell>
    </TableRow>
  );
}

function CompareChart({ a, b }: { a: RepCompareSide; b: RepCompareSide }) {
  const { mode, base } = useShownAmountMode();
  const unit = unitFor(mode);
  const reducedMotion = useReducedMotion();
  // Both groups on the same days: each side's running total at the end of each day either traded.
  const keys = [...new Set([...a.cumulative, ...b.cumulative].map((p) => p.key))].sort();
  const labelOf = new Map([...a.cumulative, ...b.cumulative].map((p) => [p.key, p.label]));
  const at = (side: RepCompareSide, key: string) => {
    const upTo = side.cumulative.filter((p) => p.key <= key).at(-1);
    return upTo ? (shownValue(upTo.cum, mode, base) ?? 0) : 0;
  };
  const data = [{ label: "Start", a: 0, b: 0 }, ...keys.map((k) => ({ label: labelOf.get(k)!, a: at(a, k), b: at(b, k) }))];
  const yAxis = axisFor(unit, data.flatMap((d) => [d.a, d.b]));
  return (
    <section aria-labelledby="compare-chart" className="card-surface flex flex-col gap-3 p-5">
      <h2 id="compare-chart" className="type-card-title">
        Cumulative result
      </h2>
      <div className="h-[260px]" role="img" aria-label={`Cumulative ${unit.netName}: ${a.label} against ${b.label}`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={chartTheme.margin}>
            <CartesianGrid vertical={false} stroke={colors.grid} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={axis.tickMargin} tick={tick} minTickGap={16} />
            <YAxis
              width={56}
              interval={0}
              tickLine={false}
              axisLine={false}
              tick={tick}
              domain={yAxis.domain}
              ticks={yAxis.ticks}
              tickFormatter={(v: number) => unit.tick(v, stepOf(yAxis.ticks))}
            />
            <ReferenceLine y={0} stroke={colors.cursor} />
            <Tooltip
              cursor={{ stroke: colors.cursor }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (typeof data)[number] | undefined;
                if (!active || !p) return null;
                return (
                  <div className="flex flex-col gap-1 rounded-md bg-popover px-3 py-2 text-popover-foreground shadow-pop">
                    <p className="type-micro text-muted-foreground">{p.label}</p>
                    <p className="type-label tabular-nums">
                      {a.label}: {unit.full(p.a)}
                    </p>
                    <p className="type-label tabular-nums">
                      {b.label}: {unit.full(p.b)}
                    </p>
                  </div>
                );
              }}
            />
            <Line type="linear" dataKey="a" stroke={colors.cumulative} strokeWidth={chartTheme.line.strokeWidth} dot={false} isAnimationActive={!reducedMotion} />
            <Line type="linear" dataKey="b" stroke={colors.info} strokeWidth={chartTheme.line.strokeWidth} strokeDasharray="6 4" dot={false} isAnimationActive={!reducedMotion} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <ul className="type-label flex justify-center gap-5 text-muted-foreground" aria-hidden>
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: colors.cumulative }} /> {a.label}
        </li>
        <li className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: colors.info }} /> {b.label}
        </li>
      </ul>
    </section>
  );
}

function Results({ a, b }: { a: RepCompareSide; b: RepCompareSide }) {
  const smallA = isSmallSample(a.trades);
  const smallB = isSmallSample(b.trades);
  const diffSmall = smallA || smallB;
  const sp = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v))} pts`;
  const dash = (why: string) => <span className="type-label text-muted-foreground">— {why}</span>;
  const smallNote = [smallA ? a.label : null, smallB ? b.label : null].filter(Boolean);
  const amount = (x: RepAmount | null, small: boolean, why: string) => (x ? <AmountText amount={x} muted={small} /> : dash(why));
  const amountDiff = (x: RepAmount | null, y: RepAmount | null) => (x && y ? <AmountText amount={diff(x, y)} muted={diffSmall} /> : dash(""));
  const rate = (x: number | null) => (x === null ? dash("no trades with R") : <PlainText>{pct(x)}</PlainText>);
  const fall = (x: number | null, small: boolean) => (x === null ? dash("no trades with R") : <SignedRText value={x} muted={small} />);

  return (
    <>
      <section aria-labelledby="compare-net" className="card-surface flex flex-wrap items-end gap-x-12 gap-y-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="compare-net" className="type-label text-muted-foreground">
            Difference · {a.label} − {b.label}
          </h2>
          <AmountText amount={diff(a.net, b.net)} className="type-kpi-hero" muted={diffSmall} />
        </div>
        {[a, b].map((s, i) => (
          <div key={i} className="flex flex-col gap-1 pb-1.5">
            <p className="type-label text-muted-foreground">
              {s.label} · {plural(s.trades)} · {s.rangeLabel}
            </p>
            <AmountText amount={s.net} className="type-kpi" muted={i === 0 ? smallA : smallB} />
          </div>
        ))}
        {smallNote.length ? (
          <div className="pb-2">
            <LowSamplePill text={`${smallNote.join(" and ")} ${smallNote.length === 1 ? "has" : "have"} fewer than 10 trades, so ${smallNote.length === 1 ? "its" : "their"} figures are greyed.`} />
          </div>
        ) : null}
      </section>

      <section aria-labelledby="compare-table" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="compare-table" className="type-card-title">
          Side by side
        </h2>
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead className="type-micro text-muted-foreground">Figure</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Group #1 · {a.label}</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Group #2 · {b.label}</TableHead>
              <TableHead className="type-micro text-right text-muted-foreground">Difference (#1 − #2)</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <Row label="Trades" a={a.trades} b={b.trades} diff={<span className="tabular-nums">{`${a.trades - b.trades > 0 ? "+" : a.trades - b.trades < 0 ? "\u2212" : ""}${Math.abs(a.trades - b.trades)}`}</span>} smallA={false} smallB={false} />
            <Row label="Net result" a={<AmountText amount={a.net} muted={smallA} />} b={<AmountText amount={b.net} muted={smallB} />} diff={amountDiff(a.net, b.net)} smallA={smallA} smallB={smallB} />
            <Row
              label="Win %"
              a={rate(a.winRatePct)}
              b={rate(b.winRatePct)}
              diff={a.winRatePct === null || b.winRatePct === null ? dash("") : <PlainText>{sp(a.winRatePct - b.winRatePct)}</PlainText>}
              smallA={smallA}
              smallB={smallB}
            />
            <Row
              label="Profit factor (R)"
              a={a.profitFactor === null ? dash("no losses") : <PlainText>{ratio(a.profitFactor)}</PlainText>}
              b={b.profitFactor === null ? dash("no losses") : <PlainText>{ratio(b.profitFactor)}</PlainText>}
              diff={a.profitFactor === null || b.profitFactor === null ? dash("") : <PlainText>{ratio(a.profitFactor - b.profitFactor)}</PlainText>}
              smallA={smallA}
              smallB={smallB}
            />
            <Row
              label={`Trade expectancy (R, of ${a.expectancyTrades} / ${b.expectancyTrades})`}
              a={<SignedRText value={a.expectancyR} bySign muted={isSmallSample(a.expectancyTrades)} />}
              b={<SignedRText value={b.expectancyR} bySign muted={isSmallSample(b.expectancyTrades)} />}
              diff={a.expectancyR === null || b.expectancyR === null ? dash("") : <SignedRText value={a.expectancyR - b.expectancyR} muted />}
              smallA={smallA}
              smallB={smallB}
            />
            <Row label="Average win" a={amount(a.avgWin, smallA, "no wins")} b={amount(b.avgWin, smallB, "no wins")} diff={amountDiff(a.avgWin, b.avgWin)} smallA={smallA} smallB={smallB} />
            <Row label="Average loss" a={amount(a.avgLoss, smallA, "no losses")} b={amount(b.avgLoss, smallB, "no losses")} diff={amountDiff(a.avgLoss, b.avgLoss)} smallA={smallA} smallB={smallB} />
            <Row
              label="Deepest fall of the group's trades (R)"
              a={fall(a.deepestFallR, smallA)}
              b={fall(b.deepestFallR, smallB)}
              diff={a.deepestFallR === null || b.deepestFallR === null ? dash("") : <SignedRText value={a.deepestFallR - b.deepestFallR} muted />}
              smallA={smallA}
              smallB={smallB}
            />
          </TableBody>
        </Table>
        <p className="type-label text-muted-foreground">A group is not an account, so its fall is measured on its own cumulative net R, with no balance or %.</p>
      </section>

      <CompareChart a={a} b={b} />
    </>
  );
}

export interface CompareTabProps {
  /** The filter categories each group picks from (your own data, as the header's Filters). */
  readonly spec: readonly SpecCategory[];
  /** Each group's params as the page read them (unprefixed query strings). */
  readonly groups: Readonly<Record<CompareGroupId, string>>;
  /** Both sides once generated; null shows the prompt. */
  readonly sides: readonly [RepCompareSide, RepCompareSide] | null;
  /** Where Reset goes; by default this page with no groups. */
  readonly resetHref?: string;
}

/**
 * Compare (design-direction §2.8, `39f1aaef`): two groups, each picked with the filter categories and
 * its own date range, then Generate report. Both groups live in the URL (`a.*`, `b.*`), so a
 * comparison can be shared and Back works.
 */
export function CompareTab({ spec, groups, sides, resetHref }: CompareTabProps) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [drafts, setDrafts] = useState<Record<CompareGroupId, GroupDraft>>(() => ({ a: draftOf(groups.a, spec), b: draftOf(groups.b, spec) }));
  const go = (p: URLSearchParams) => {
    const q = p.toString();
    start(() => router.replace(`${pathname}${q ? `?${q}` : ""}` as Route, { scroll: false }));
  };
  const generate = () => {
    let p = new URLSearchParams(params);
    for (const g of COMPARE_GROUPS) p = withGroupParams(p, g, paramsOf(drafts[g], spec));
    p.set("generate", "1");
    go(p);
  };
  const reset = () => {
    setDrafts({ a: draftOf("", spec), b: draftOf("", spec) });
    if (resetHref) {
      start(() => router.replace(resetHref as Route, { scroll: false }));
      return;
    }
    const p = withoutGroups(params);
    p.delete("generate");
    go(p);
  };
  // Drafts that differ from the URL: the report below is for the groups as last generated.
  // Two identical groups compare a set with itself: Generate waits until they differ.
  const same = paramsOf(drafts.a, spec).toString() === paramsOf(drafts.b, spec).toString();
  const stale = sides !== null && COMPARE_GROUPS.some((g) => paramsOf(drafts[g], spec).toString() !== paramsOf(draftOf(groups[g], spec), spec).toString());

  return (
    <div className={cn("flex flex-col gap-6 transition-opacity", pending && "opacity-60")} aria-busy={pending || undefined}>
      <div className="grid grid-cols-1 max-w-[2000px] gap-6 lg:grid-cols-2">
        <GroupCard title="Group #1" spec={spec} draft={drafts.a} onChange={(d) => setDrafts((x) => ({ ...x, a: d }))} />
        <GroupCard title="Group #2" spec={spec} draft={drafts.b} onChange={(d) => setDrafts((x) => ({ ...x, b: d }))} />
      </div>
      <div className="flex items-center justify-end gap-2">
        {stale ? (
          <p className="type-label mr-auto text-muted-foreground" role="status">
            The groups have changed: generate the report to see them.
          </p>
        ) : null}
        <Button variant="secondary" onClick={reset}>
          Reset
        </Button>
        <Button onClick={generate} disabled={same} aria-describedby={same ? "compare-same" : undefined}>
          Generate report
        </Button>
      </div>
      {same ? (
        <p id="compare-same" className="type-label -mt-4 text-right text-muted-foreground">
          The two groups are the same: change either one to compare.
        </p>
      ) : null}

      {!sides ? (
        <div className="card-surface flex flex-col items-center gap-3 px-6 py-14 text-center">
          <ColumnGlyph size={48} className="text-bronze" />
          <p className="type-card-title">Pick two groups and generate the report</p>
          <p className="type-label text-muted-foreground">Each group takes any of your filters and its own date range.</p>
        </div>
      ) : (
        <div className="flex max-w-[1600px] flex-col gap-6">
          <Results a={sides[0]} b={sides[1]} />
        </div>
      )}
    </div>
  );
}
