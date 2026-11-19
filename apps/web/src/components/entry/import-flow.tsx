"use client";

import { ArrowLeft, CircleAlert, CircleCheck, FileUp, Undo2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ColumnGlyph } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, useViewMode } from "@/lib/view-mode";
import { COLUMN_MAPPING, importedThrough18Nov, previewImport, sampleExport, type ImportTrade } from "@/lab/import-data";

const ZONES = [
  { value: "server", label: "cTrader server time (Eastern European, UTC+2/+3)" },
  { value: "uk", label: "Europe/London" },
] as const;
const CURRENCIES = [{ value: "USD", label: "USD (the account's currency)" }] as const;

function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
      <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> {label}
    </Link>
  );
}

/** Upload (design-direction §2.5, `58269e56`): time zone, file currency and the drop zone. */
export function ImportUpload() {
  return (
    <div className="flex flex-col gap-6">
      <Back href="/lab/add-trade" label="Add trade" />
      <section aria-labelledby="import-upload" className="card-surface flex max-w-3xl flex-col gap-5 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="import-upload" className="type-card-title">
            Import a cTrader file · FTMO 100k · Challenge
          </h2>
          <p className="type-label text-muted-foreground">Export your history from cTrader as CSV. Commission and swap come from the file.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <span className="type-label text-muted-foreground">Time zone of the file</span>
            <Select items={ZONES} defaultValue="server">
              <SelectTrigger aria-label="Time zone of the file" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ZONES.map((z) => (
                  <SelectItem key={z.value} value={z.value}>
                    {z.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <span className="type-label text-muted-foreground">Times are shown in UK time after import.</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="type-label text-muted-foreground">File currency</span>
            <Select items={CURRENCIES} defaultValue="USD">
              <SelectTrigger aria-label="File currency" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-input px-6 py-10 text-center">
          <FileUp aria-hidden strokeWidth={1.5} className="size-7 text-muted-foreground" />
          <p className="type-body">Drop a cTrader CSV here</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/lab/import/preview" className={buttonVariants({ variant: "secondary" })}>
              Use the sample file
            </Link>
            <Link href="/lab/import/first" className={buttonVariants({ variant: "secondary" })}>
              Sample: first import
            </Link>
          </div>
          <p className="type-label text-muted-foreground">Lab: the sample is the fixture month in your export&rsquo;s columns.</p>
        </div>
      </section>
    </div>
  );
}

function TradeRowView({ t, stopValue, onStop }: { t: ImportTrade; stopValue: string; onStop?: (v: string) => void }) {
  const mode = useViewMode((s) => s.mode);
  const money = (v: number) => (mode === "privacy" ? MASK : formatUsd(v));
  return (
    <TableRow className="h-11">
      <TableCell className="tabular-nums">{t.openUk.slice(0, 16).replace("T", " ")}</TableCell>
      <TableCell>{t.pair}</TableCell>
      <TableCell className="font-semibold uppercase">{t.direction}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{t.entry.toFixed(5)}</TableCell>
      <TableCell className="text-right tabular-nums">{t.closes.length}</TableCell>
      <TableCell className={cn("text-right tabular-nums", mode !== "privacy" && (t.net > 0 ? "text-laurel" : t.net < 0 ? "text-terracotta" : ""))}>{money(t.net)}</TableCell>
      <TableCell className="min-w-56">
        {t.stop.kind === "given" ? (
          <span className="font-mono tabular-nums">{t.stop.stop.toFixed(5)}</span>
        ) : t.stop.kind === "none" ? (
          <span className="type-label text-ochre">No stop in the file</span>
        ) : (
          <span className="flex flex-col gap-1">
            <span className="type-label inline-flex items-center gap-1 text-ochre">
              <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> Initial stop needed
            </span>
            <Input
              aria-label={`Initial stop for ${t.pair} ${t.openUk.slice(0, 10)}`}
              inputMode="decimal"
              placeholder={`File shows ${t.stop.fileStops.map((s) => s.toFixed(5)).join(", ")}`}
              className="h-8 font-mono tabular-nums"
              value={stopValue}
              onChange={(e) => onStop?.(e.target.value)}
            />
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

/**
 * Preview (design-direction §2.5; the format from Ikram's export): the column mapping, then what
 * the import would do: new, already imported (Position ID + close time + volume), and trades
 * whose stop was moved and need the initial stop (Ikram, 19 Nov 2026).
 */
export function ImportPreview({ first = false }: { first?: boolean }) {
  const preview = useMemo(() => previewImport(sampleExport(), first ? new Set() : importedThrough18Nov()), [first]);
  const [stops, setStops] = useState<Record<string, string>>({});
  const pendingStops = preview.needsStop.filter((t) => !(Number(stops[t.positionId]) > 0)).length;

  return (
    <div className="flex flex-col gap-6">
      <Back href="/lab/import" label="Choose another file" />
      <section aria-labelledby="import-summary" className="card-surface flex flex-wrap items-end gap-x-12 gap-y-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="import-summary" className="type-label text-muted-foreground">
            {first ? "First import" : "trades-export.csv"} · {preview.trades.length} trades in the file
          </h2>
          <p className="type-kpi-hero tabular-nums">{preview.fresh.length} new</p>
        </div>
        <dl className="flex flex-wrap gap-x-10 gap-y-3 pb-1.5">
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Already imported</dt>
            <dd className="text-sm font-semibold tabular-nums">{preview.duplicates.length} (skipped)</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Initial stop needed</dt>
            <dd className="text-sm font-semibold tabular-nums">{preview.needsStop.length}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Net checks</dt>
            <dd className="text-sm font-semibold tabular-nums">{preview.netMismatches.length ? `${preview.netMismatches.length} rows disagree` : "All rows add up"}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="import-mapping" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="import-mapping" className="type-card-title">
          Columns
        </h2>
        <p className="type-label text-muted-foreground">Times in the file are cTrader server time and are converted to UK time.</p>
        <div className="grid gap-x-8 sm:grid-cols-2">
          {COLUMN_MAPPING.map((m) => (
            <div key={m.column} className="flex items-baseline justify-between gap-4 border-b border-border py-1.5 text-[13px]">
              <span className="font-mono">{m.column}</span>
              <span className={cn("text-right", m.field === "Not used" ? "text-muted-foreground" : undefined)}>{m.field}</span>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="import-new" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="import-new" className="type-card-title">
          New trades
        </h2>
        {preview.fresh.length ? (
          <div className="overflow-x-auto">
            <Table className="text-[13px]">
              <caption className="sr-only">Trades this import would add</caption>
              <TableHeader>
                <TableRow>
                  <TableHead className="type-micro text-muted-foreground">Opened (UK)</TableHead>
                  <TableHead className="type-micro text-muted-foreground">Pair</TableHead>
                  <TableHead className="type-micro text-muted-foreground">Side</TableHead>
                  <TableHead className="type-micro text-right text-muted-foreground">Entry</TableHead>
                  <TableHead className="type-micro text-right text-muted-foreground">Closes</TableHead>
                  <TableHead className="type-micro text-right text-muted-foreground">Net</TableHead>
                  <TableHead className="type-micro text-muted-foreground">Stop</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.fresh.map((t) => (
                  <TradeRowView key={t.positionId} t={t} stopValue={stops[t.positionId] ?? ""} onStop={(v) => setStops((s) => ({ ...s, [t.positionId]: v }))} />
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="type-label text-muted-foreground">Nothing new in this file.</p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
          {pendingStops ? (
            <p className="type-label text-muted-foreground">
              {pendingStops} {pendingStops === 1 ? "trade has" : "trades have"} no initial stop yet and will import with the No stop flag.
            </p>
          ) : null}
          <Link href="/lab/import/done" className={buttonVariants()}>
            Import {preview.fresh.length} {preview.fresh.length === 1 ? "trade" : "trades"}
          </Link>
        </div>
      </section>
    </div>
  );
}

/** Done: the count, Undo import (the whole batch), and the way to the trades. */
export function ImportDone() {
  const [undone, setUndone] = useState(false);
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="import-done" className="card-surface flex max-w-2xl flex-col items-center gap-4 px-6 py-12 text-center">
        {undone ? <ColumnGlyph size={56} className="text-bronze" /> : <CircleCheck aria-hidden strokeWidth={1.5} className="size-10 text-laurel" />}
        <h2 id="import-done" className="type-card-title">
          {undone ? "Import undone" : "1 trade imported"}
        </h2>
        <p className="type-label text-muted-foreground">
          {undone ? "The batch is removed; nothing else changed." : "19 Nov · EUR/USD short. 11 trades were already in the journal and were skipped."}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {undone ? null : (
            <Button variant="secondary" onClick={() => setUndone(true)}>
              <Undo2 aria-hidden strokeWidth={1.5} /> Undo import
            </Button>
          )}
          <Link href="/lab/trades/table" className={buttonVariants()}>
            Go to trades
          </Link>
        </div>
      </section>
    </div>
  );
}
