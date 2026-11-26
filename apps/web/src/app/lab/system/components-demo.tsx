import { checkExcursion, computeR } from "@chartemis/core";
import { CalendarDays, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { hardRuleFor, passMarkOf } from "@/lab/fixture-review";
import type { ReactNode } from "react";
import { FilterPanel } from "@/components/filter-panel";
import { AutoFailFlag, DataQualityFlag, NoStopFlag, RuleBreakBadge } from "@/components/flags";
import { HeatMap } from "@/components/heat-map";
import { MonthCalendar } from "@/components/month-calendar";
import { RValue } from "@/components/r-value";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { SampleSized } from "@/components/sample-size";
import { StarRating } from "@/components/star-rating";
import { EmptyState, Loader, StatWidgetSkeleton, TableRowsSkeleton } from "@/components/states";
import { FixtureTagChip as TagChip } from "@/lab/fixture-tag-chip";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { FIXTURE_TRADES, rByModel } from "@/lab/fixtures";
import { calendarDays, FILTER_CATEGORIES, FIXTURE_TODAY, gradesFor, journalHeatMap } from "@/lab/system-data";

/** Sample-size rows, computed from the fixture trades so they always add up to the month's net R. */
const SAMPLE_ROWS = [
  { label: "All trades", ...rByModel() },
  ...(["Traditional SMC", "SLQ", "SMC 2.0"] as const).map((model) => ({ label: model, ...rByModel(model) })),
];

function SampleRow({ label, r, trades }: { label: string; r: number; trades: number }) {
  return (
    <>
      <dt>{label}</dt>
      <dd>
        <SampleSized trades={trades}>
          <RValue value={r} />
        </SampleSized>
      </dd>
    </>
  );
}

function Card({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`card-surface flex flex-col gap-4 p-5 ${className ?? ""}`}>
      <div className="flex flex-col gap-1">
        <h3 className="type-card-title">{title}</h3>
        {note ? <p className="type-label text-muted-foreground">{note}</p> : null}
      </div>
      {children}
    </section>
  );
}

const byDay = (day: string) => FIXTURE_TRADES.find((t) => t.day === day)!;

/** fixtures.md "Data-integrity fixture": the 12 Oct trade as TradeZella stored it, and as reviewed. */
const OCT_12 = {
  direction: "long",
  entry: 1.12016,
  lots: 16,
  pipSize: 0.0001,
  pipValuePerLot: 10,
  grossPnl: 1120,
  commission: 80,
  swap: 0,
} as const;

export function ControlsDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <Card title="Page header controls" note="Filters, date range, account and view mode sit together on every page. R is the default view.">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex h-8 items-center rounded-md bg-raised">
            <Button variant="ghost" className="rounded-r-none">
              <SlidersHorizontal aria-hidden strokeWidth={1.5} /> 2 filters
            </Button>
            <Button variant="ghost" size="icon-sm" className="mr-0.5" aria-label="Clear filters">
              <X aria-hidden strokeWidth={1.5} />
            </Button>
          </span>
          <Button variant="secondary">
            <CalendarDays aria-hidden strokeWidth={1.5} /> Nov 2026 <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
          <Button variant="secondary">
            FTMO 100k · Challenge <ChevronDown aria-hidden strokeWidth={1.5} />
          </Button>
          <ViewModeSwitch />
        </div>
      </Card>
      <Card title="Notes toolbar" note="Look only. The editor behind it is chosen in Phase 4.">
        <RichTextToolbar className="w-fit" />
      </Card>
      <Card title="Filter panel" note="Category list on the left, options on the right. A subset of the full filter list; tag options come from the taxonomy." className="xl:col-span-2">
        <FilterPanel categories={FILTER_CATEGORIES} defaultSelected={["Symbol:EUR/USD", "Reviewed:Reviewed"]} />
      </Card>
    </div>
  );
}

export function DataDisplayDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Card title="Trade table" note="40px rows, quiet header, tabular figures. Hover or Tab onto a tag or star for its meaning." className="xl:col-span-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Opened</TableHead>
              <TableHead>Symbol</TableHead>
              <TableHead>Side</TableHead>
              <TableHead>Model</TableHead>
              <TableHead>Setup</TableHead>
              <TableHead>Window</TableHead>
              <TableHead className="text-right">Net R</TableHead>
              <TableHead>Stars</TableHead>
              <TableHead>Flags</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {FIXTURE_TRADES.map((t) => (
              <TableRow key={t.day}>
                <TableCell className="tabular-nums">
                  {t.day} <span className="text-muted-foreground">{t.time}</span>
                </TableCell>
                <TableCell className="font-medium">{t.pair}</TableCell>
                <TableCell>{t.direction}</TableCell>
                <TableCell>{t.model}</TableCell>
                <TableCell>
                  <TagChip category="setups" value={t.setup} />
                </TableCell>
                <TableCell>
                  <TagChip category="executionWindow" value={t.window} />
                </TableCell>
                <TableCell className="text-right">
                  <RValue value={t.r} />
                </TableCell>
                <TableCell>
                  <StarRating grades={gradesFor(t)} passMark={passMarkOf(t.model)} automaticFail={t.autoFail !== null} />
                </TableCell>
                <TableCell>
                  <span className="flex gap-1.5">
                    {t.ruleBreak ? <RuleBreakBadge /> : null}
                    {t.autoFail ? <AutoFailFlag rule={hardRuleFor(t.model, t.autoFail).text} /> : null}
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <Card title="Month calendar" note="Net R per day, a journal mark on logged days, weekly totals on the right." className="xl:col-span-2">
        <MonthCalendar year={2026} month={11} days={calendarDays()} today={FIXTURE_TODAY} />
      </Card>
      <Card title="Heat map" note="Placeholder values: journaled days from the fixture month. Progress Tracker scores are not in the fixtures yet.">
        <HeatMap cells={journalHeatMap()} />
      </Card>
    </div>
  );
}

export function TradeSemanticsDemo() {
  const tradeZellaStop = computeR({ ...OCT_12, stop: 1.12016 });
  const noStop = computeR({ ...OCT_12, stop: null });
  const reviewed = computeR({ ...OCT_12, stop: 1.11979 });
  // fixtures.md gives TradeZella's MFE (1.1195) but no MAE; the entry price stands in for MAE.
  const excursion = checkExcursion({ direction: "long", entry: 1.12016, exit: 1.12086, mfe: 1.1195, mae: 1.12016 });

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Card title="Star rating" note="Five stars, each a pass or a fail against the trade's own model: 5/5, 3/5, unreviewed, then the detailed 3/5.">
        <div className="flex flex-col gap-3">
          <StarRating grades={gradesFor(byDay("5 Nov"))} passMark={passMarkOf("Traditional SMC")} />
          <StarRating grades={gradesFor(byDay("3 Nov"))} passMark={passMarkOf("SLQ")} />
          <StarRating grades={gradesFor(byDay("19 Nov"))} passMark={passMarkOf("SLQ")} />
        </div>
        <StarRating variant="detailed" grades={gradesFor(byDay("3 Nov"))} passMark={passMarkOf("SLQ")} />
      </Card>
      <Card title="Review detail · 16 Nov" note="A 4/5 review that carries an automatic fail. The flags sit beside the stars and are never counted as a star." className="xl:col-span-2">
        <div className="flex flex-wrap gap-2">
          <RuleBreakBadge />
          <AutoFailFlag rule={hardRuleFor("SLQ", "no dxy confirmation").text} />
          <TagChip category="mistakes" value="no dxy confirmation" />
        </div>
        <StarRating variant="detailed" automaticFail grades={gradesFor(byDay("16 Nov"))} passMark={passMarkOf("SLQ")} />
      </Card>
      <Card title="R is never blank" note="The 12 Oct trade, through computeR. TradeZella stored a stop equal to the entry and showed “--”.">
        <dl className="type-body grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3">
          <dt className="text-muted-foreground">Review stop 1.11979</dt>
          <dd>
            <RValue value={reviewed} />
          </dd>
          <dt className="text-muted-foreground">TradeZella stop = entry</dt>
          <dd>
            <RValue value={tradeZellaStop} />
          </dd>
          <dt className="text-muted-foreground">No stop recorded</dt>
          <dd>
            <RValue value={noStop} />
          </dd>
          <dt className="text-muted-foreground">MFE 1.1195 on a long that exited 1.12086</dt>
          <dd>{excursion.ok ? "—" : <DataQualityFlag issues={excursion.issues} />}</dd>
          <dt className="text-muted-foreground">Stand-alone flag</dt>
          <dd>
            <NoStopFlag />
          </dd>
        </dl>
      </Card>
      <Card title="Tags" note="A tag shows its playbook description as a tooltip, where the playbook gives one.">
        <div className="flex flex-wrap gap-2">
          <TagChip category="setups" value="slq london sweep asia" />
          <TagChip category="setups" value="smc 2.0 m5 liquidation" />
          <TagChip category="trend" value="trending" />
          <TagChip category="poi" value="strong" />
          <TagChip category="executionWindow" value="8 - 9am" />
          <TagChip category="mistakes" value="premature breakeven" />
          <TagChip category="mistakes" value="wrong trigger" />
        </div>
      </Card>
      <Card title="Sample size" note="Every tag statistic shows its trade count. Under 10 trades it is greyed.">
        <dl className="type-body grid grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-3">
          {SAMPLE_ROWS.map((row) => (
            <SampleRow key={row.label} {...row} />
          ))}
        </dl>
      </Card>
    </div>
  );
}

export function StatesDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Card title="Empty state">
        <EmptyState
          title="No trades in this range"
          description="Change the date range or clear the filters to see trades."
          action={<Button variant="secondary">Clear filters</Button>}
        />
      </Card>
      <Card title="Loading">
        <Loader />
      </Card>
      <Card title="Skeletons" note="Shaped like the content they stand in for.">
        <StatWidgetSkeleton />
        <TableRowsSkeleton rows={3} />
      </Card>
    </div>
  );
}
