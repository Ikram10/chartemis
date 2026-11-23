"use client";

import { LayoutGrid, MoreVertical, Plus, Rows3 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { isSmallSample, SampleSized } from "@/components/sample-size";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { modelHeadline, modelHeadlineTies, modelStats, STRATEGIES, type ModelSlug } from "@/lab/models-data";
import { AmountText, pct, PlainText, ratio, SignedRText, useNetLabel } from "@/components/reports/stat-parts";
import { ModelIcon } from "./model-icon";

const plural = (n: number) => `${n} ${n === 1 ? "trade" : "trades"}`;
const HEADLINES = [
  { key: "best", label: "Best performing model" },
  { key: "least", label: "Least performing model" },
  { key: "mostActive", label: "Most active model" },
  { key: "bestWinRate", label: "Best win rate" },
] as const;

/** Four headline cards over the three models (`e3695629`), each with its trade count; ties are named. */
function Headlines() {
  const rows = modelHeadline();
  const ties = modelHeadlineTies();
  if (!rows || !ties) return null;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
      {HEADLINES.map(({ key, label }, i) => {
        const row = rows[i]!;
        const tie = ties[key] > 1 ? `${ties[key]} models tied` : null;
        const name = STRATEGIES.find((s) => s.id === row.slug)!.name;
        return (
          <section key={key} aria-label={label} className={cn("card-surface flex flex-col gap-2 p-5", i === 0 && "md:col-span-2")}>
            <p className="type-label text-muted-foreground">{label}</p>
            <p className="flex items-center gap-2 text-base font-semibold">
              <ModelIcon slug={row.slug} />
              {name}
              {tie ? <span className="type-label font-normal text-muted-foreground">· {tie}</span> : null}
            </p>
            <SampleSized trades={row.trades} className="flex-wrap gap-y-1">
              {key === "bestWinRate" ? (
                <PlainText className={cn("type-kpi", isSmallSample(row.trades) && "text-muted-foreground")}>{pct(row.winRatePct)}</PlainText>
              ) : key === "mostActive" ? (
                <span className="type-kpi tabular-nums">
                  {row.trades}
                  <span className="sr-only"> {plural(row.trades)}</span>
                </span>
              ) : (
                <AmountText amount={row.net} muted={isSmallSample(row.trades)} className={i === 0 ? "type-kpi-hero" : "type-kpi"} />
              )}
            </SampleSized>
          </section>
        );
      })}
    </div>
  );
}

export function RowMenu({ name }: { name: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`${name} actions`} className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring">
        <MoreVertical aria-hidden strokeWidth={1.5} className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem disabled>Edit (coming soon)</DropdownMenuItem>
        <DropdownMenuItem disabled>Archive (coming soon)</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ModelsTable() {
  const netLabel = useNetLabel();
  return (
    <Table>
      <caption className="sr-only">Models, November 2026</caption>
      <TableHeader>
        <TableRow>
          <TableHead>Model</TableHead>
          <TableHead className="text-right">Missed trades</TableHead>
          <TableHead className="text-right">Average loser</TableHead>
          <TableHead className="text-right">Average winner</TableHead>
          <TableHead className="text-right">{netLabel("Net result")}</TableHead>
          <TableHead className="text-right">Profit factor</TableHead>
          <TableHead className="text-right">Trades</TableHead>
          <TableHead className="text-right">Expectancy</TableHead>
          <TableHead className="text-right">Win rate</TableHead>
          <TableHead className="w-10">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {STRATEGIES.map((s) => {
          const st = modelStats(s.id);
          const muted = isSmallSample(st.trades);
          return (
            <TableRow key={s.id}>
              <TableCell>
                <Link href={`/lab/strategies/${s.id}`} className="inline-flex items-center gap-2 rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  <ModelIcon slug={s.id} />
                  {s.name}
                </Link>
              </TableCell>
              <TableCell className="text-right tabular-nums text-muted-foreground">
                —<span className="sr-only">not in the sample data yet</span>
              </TableCell>
              <TableCell className="text-right">{st.losses ? <AmountText amount={st.avgLoss} muted={muted} /> : <span className="text-muted-foreground">— no losses</span>}</TableCell>
              <TableCell className="text-right">{st.wins ? <AmountText amount={st.avgWin} muted={muted} /> : <span className="text-muted-foreground">— no wins</span>}</TableCell>
              <TableCell className="text-right">
                <AmountText amount={st.net} muted={muted} />
              </TableCell>
              <TableCell className={cn("text-right", muted && "text-muted-foreground")}>
                <PlainText>{st.profitFactor === null ? "— no losses" : ratio(st.profitFactor)}</PlainText>
              </TableCell>
              <TableCell className="text-right tabular-nums">{st.trades}</TableCell>
              <TableCell className="text-right">
                <SignedRText value={st.expectancyR} bySign muted={isSmallSample(st.expectancyTrades)} />
                <span className="type-label ml-1 font-normal text-muted-foreground">of {st.expectancyTrades}</span>
              </TableCell>
              <TableCell className={cn("text-right", muted && "text-muted-foreground")}>
                <PlainText>{pct(st.winRatePct)}</PlainText>
              </TableCell>
              <TableCell>
                <RowMenu name={s.name} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function ModelsGrid() {
  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {STRATEGIES.map((s) => {
        const st = modelStats(s.id);
        const muted = isSmallSample(st.trades);
        return (
          <li key={s.id} className="card-surface flex flex-col gap-4 p-5">
            <Link href={`/lab/strategies/${s.id}`} className="inline-flex items-center gap-2 self-start rounded-sm text-base font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              <ModelIcon slug={s.id} />
              {s.name}
            </Link>
            <dl className="grid grid-cols-2 gap-3">
              <GridFigure label="Net result">
                <AmountText amount={st.net} muted={muted} />
              </GridFigure>
              <GridFigure label="Win rate">
                <PlainText className={cn(muted && "text-muted-foreground")}>{pct(st.winRatePct)}</PlainText>
              </GridFigure>
              <GridFigure label="Profit factor">
                <PlainText className={cn(muted && "text-muted-foreground")}>{st.profitFactor === null ? "— no losses" : ratio(st.profitFactor)}</PlainText>
              </GridFigure>
              <GridFigure label="Trades">
                <PlainText>{String(st.trades)}</PlainText>
              </GridFigure>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function GridFigure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </div>
  );
}

/** Models list (design-direction §2.9, `e3695629`): SLQ, Traditional SMC and SMC 2.0 as three flat rows. */
export function ModelsList({ view }: { view: "table" | "grid" }) {
  const [status, setStatus] = useState<"active" | "archived">("active");
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-end gap-3">
        <span className="type-label text-muted-foreground">Model builder coming soon</span>
        <Button variant="outline" disabled>
          <Plus aria-hidden strokeWidth={1.5} />
          Create model
        </Button>
      </div>
      <Headlines />
      <section aria-labelledby="models-table" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="models-table" className="sr-only">
            All models
          </h2>
          <SegmentedControl
            label="Status"
            value={status}
            onValueChange={setStatus}
            options={[
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
            ]}
          />
          <nav aria-label="Layout" className="flex gap-1">
            <ViewLink href="/lab/strategies" label="Table view" active={view === "table"} icon={<Rows3 aria-hidden strokeWidth={1.5} className="size-4" />} />
            <ViewLink href="/lab/strategies/grid" label="Card view" active={view === "grid"} icon={<LayoutGrid aria-hidden strokeWidth={1.5} className="size-4" />} />
          </nav>
        </div>
        {status === "archived" ? (
          <p className="type-body py-8 text-center text-muted-foreground">No archived models.</p>
        ) : view === "grid" ? (
          <ModelsGrid />
        ) : (
          <ModelsTable />
        )}
        <p className="type-label text-muted-foreground">Figures under 10 trades are greyed. Missed trades aren&rsquo;t in the sample data yet.</p>
      </section>
    </div>
  );
}

function ViewLink({ href, label, active, icon }: { href: string; label: string; active: boolean; icon: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-raised text-primary" : "text-muted-foreground hover:bg-raised hover:text-foreground",
      )}
    >
      {icon}
    </Link>
  );
}

export type { ModelSlug };
