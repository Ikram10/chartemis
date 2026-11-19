"use client";

import { computeR, pipValuePerLotUsd, validateStop, type StopRejection } from "@chartemis/core";
import { ArrowLeft, CircleAlert, CircleCheck, FileUp, Undo2 } from "lucide-react";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { RValue } from "@/components/r-value";
import { ColumnGlyph } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, useViewMode } from "@/lib/view-mode";
import { COLUMN_MAPPING, importedThrough18Nov, previewImport, sampleExport, type ImportTrade } from "@/lab/import-data";
import { PIP } from "@/lab/trade-entry";

const ZONES = [
  { value: "server", label: "cTrader server time (UTC+2/+3)" },
  { value: "uk", label: "Europe/London" },
] as const;
const CURRENCIES = [{ value: "USD", label: "USD (the account's currency)" }] as const;
const STOP_WORDS: Record<StopRejection, string> = {
  "no-stop": "No stop",
  "stop-equals-entry": "Equals the entry price",
  "stop-on-profit-side": "On the profit side of entry",
};

function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
      <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> {label}
    </Link>
  );
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "19 Nov 08:42" from a UK "YYYY-MM-DDTHH:MM:SS". */
const shortDate = (uk: string) => `${Number(uk.slice(8, 10))} ${MONTHS[Number(uk.slice(5, 7)) - 1]} ${uk.slice(11, 16)}`;

const sideOf = (t: ImportTrade) => (t.direction === "Long" ? "long" : "short");

/** Upload (design-direction §2.5, `58269e56`): time zone, file currency and the drop zone. */
export function ImportUpload() {
  const id = useId();
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-6">
      <Back href="/lab/add-trade" label="Add trade" />
      <section aria-labelledby="import-upload" className="card-surface flex max-w-3xl flex-col gap-5 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="import-upload" className="type-card-title">
            Import a cTrader file
          </h2>
          <p className="type-label text-muted-foreground">Export your history from cTrader as CSV. Commission and swap come from the file.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-zone`} className="type-label text-muted-foreground">
              Time zone of the file
            </label>
            <Select items={ZONES} defaultValue="server">
              <SelectTrigger id={`${id}-zone`} className="h-9 w-full">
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
            <span className="type-label text-muted-foreground">cTrader writes Eastern European time; trades are shown in UK time.</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-currency`} className="type-label text-muted-foreground">
              File currency
            </label>
            <Select items={CURRENCIES} defaultValue="USD">
              <SelectTrigger id={`${id}-currency`} className="h-9 w-full">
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
          <p className="type-body">Drop a cTrader CSV here, or</p>
          <label className={cn(buttonVariants(), "cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring")}>
            Choose file
            <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => setPicked(e.target.files?.[0]?.name ?? null)} />
          </label>
          {picked ? (
            <p role="status" className="type-label text-muted-foreground">
              The lab does not read files. Use a sample below.
            </p>
          ) : null}
          <p className="type-label text-muted-foreground">
            Lab samples (the fixture month in your export&rsquo;s columns):{" "}
            <Link href="/lab/import/preview" className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              this month again
            </Link>{" "}
            ·{" "}
            <Link href="/lab/import/first" className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              a first import
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}

/** Net R for an import row once its stop is known (core computeR, net of commission and swap). */
function rFor(t: ImportTrade, stop: number | null) {
  // Risk uses the pip value at entry; the file's profit is already converted at each exit's rate.
  const pipValue = pipValuePerLotUsd(t.pair === "EUR/USD" ? "EURUSD" : "USDCAD", t.pair === "USD/CAD" ? t.entry : undefined);
  return computeR({
    direction: sideOf(t),
    entry: t.entry,
    stop,
    lots: t.lots,
    pipSize: PIP,
    pipValuePerLot: pipValue,
    grossPnl: t.gross,
    commission: t.commission,
    swap: t.swap,
  });
}

/** A typed initial stop: null while empty or half-typed, else core's check. */
function checkTyped(t: ImportTrade, value: string) {
  const v = Number(value);
  return value.trim() && Number.isFinite(v) && v > 0 ? { value: v, check: validateStop(sideOf(t), t.entry, v) } : null;
}

function TradeRowView({ t, stopValue, onStop, note }: { t: ImportTrade; stopValue: string; onStop?: (v: string) => void; note?: string }) {
  const mode = useViewMode((s) => s.mode);
  const id = useId();
  const typed = checkTyped(t, stopValue);
  const stop = t.stop.kind === "given" ? t.stop.stop : typed?.check.ok ? typed.value : null;
  const invalid = typed !== null && !typed.check.ok ? typed.check.reason : null;
  return (
    <TableRow className="h-11">
      <TableCell className="tabular-nums">{shortDate(t.openUk)}</TableCell>
      <TableCell>{t.pair}</TableCell>
      <TableCell>{t.direction}</TableCell>
      <TableCell className="text-right font-mono tabular-nums">{t.entry.toFixed(5)}</TableCell>
      <TableCell className="text-right tabular-nums">
        {t.closes.length}
        {note ? <span className="type-label block text-muted-foreground">{note}</span> : null}
      </TableCell>
      <TableCell className={cn("text-right tabular-nums", mode !== "privacy" && (t.net > 0 ? "text-laurel" : t.net < 0 ? "text-terracotta" : ""))}>
        {mode === "privacy" ? MASK : formatUsd(t.net)}
      </TableCell>
      <TableCell className="text-right">{stop === null ? <span className="type-label inline-flex items-center gap-1 text-ochre">
            <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> Initial stop needed
          </span> : <RValue value={rFor(t, stop)} />}</TableCell>
      <TableCell className="min-w-60">
        {t.stop.kind === "given" ? (
          <span className="font-mono tabular-nums">{t.stop.stop.toFixed(5)}</span>
        ) : t.stop.kind === "none" ? (
          <span className="type-label text-ochre">No stop in the file</span>
        ) : (
          <span className="flex flex-col gap-1">
            <Input
              id={`${id}-stop`}
              aria-label={`Initial stop needed for ${t.pair} ${shortDate(t.openUk)}`}
              placeholder="Initial stop"
              inputMode="decimal"
              aria-describedby={`${id}-file`}
              aria-invalid={invalid ? true : undefined}
              className={cn("h-8 font-mono tabular-nums", invalid && "border-ochre aria-invalid:border-ochre aria-invalid:ring-ochre/20")}
              value={stopValue}
              onChange={(e) => onStop?.(e.target.value)}
            />
            <span id={`${id}-file`} className="type-label text-muted-foreground">
              {invalid ? <span className="text-ochre">{STOP_WORDS[invalid]}</span> : <>File shows {t.stop.fileStops.map((s) => s.toFixed(5)).join(", ")}</>}
            </span>
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}

function TradesTable({ caption, children }: { caption: string; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <Table className="text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow>
            <TableHead className="type-micro text-muted-foreground">Opened (UK)</TableHead>
            <TableHead className="type-micro text-muted-foreground">Pair</TableHead>
            <TableHead className="type-micro text-muted-foreground">Side</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Entry</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Closes</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Net $</TableHead>
            <TableHead className="type-micro text-right text-muted-foreground">Net R</TableHead>
            <TableHead className="type-micro text-muted-foreground">Stop</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </Table>
    </div>
  );
}

/**
 * Preview (design-direction §2.5; the format from Ikram's export): what the import would do
 * (new trades, closes added to a trade already in, trades needing the initial stop), then the
 * column mapping. De-dupe is close by close (Ikram, 19 Nov 2026).
 */
export function ImportPreview({ first = false }: { first?: boolean }) {
  const preview = useMemo(() => previewImport(sampleExport(), first ? new Set() : importedThrough18Nov()), [first]);
  const [stops, setStops] = useState<Record<string, string>>({});
  const pendingStops = preview.needsStop.filter((t) => !checkTyped(t, stops[t.positionId] ?? "")?.check.ok).length;
  const toImport = preview.fresh.length;
  const addedCloses = preview.additions.reduce((a, x) => a + x.newCloses, 0);
  const row = (t: ImportTrade, note?: string) => (
    <TradeRowView key={t.positionId} t={t} note={note} stopValue={stops[t.positionId] ?? ""} onStop={(v) => setStops((s) => ({ ...s, [t.positionId]: v }))} />
  );

  return (
    <div className="flex flex-col gap-6">
      <Back href="/lab/import" label="Choose another file" />
      <section aria-labelledby="import-summary" className="card-surface flex flex-wrap items-end gap-x-12 gap-y-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="import-summary" className="type-label text-muted-foreground">
            {first ? "First import" : "Re-import"} · {preview.trades.length} trades in the file
          </h2>
          <p className="type-kpi-hero tabular-nums">{toImport} new</p>
        </div>
        <dl className="flex flex-wrap gap-x-10 gap-y-3 pb-1.5">
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Already imported</dt>
            <dd className="text-sm font-semibold tabular-nums">{preview.duplicates.length} (skipped)</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Closes added to trades already in</dt>
            <dd className="text-sm font-semibold tabular-nums">{addedCloses}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Initial stop needed</dt>
            <dd className="text-sm font-semibold tabular-nums">{preview.needsStop.length}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="type-label text-muted-foreground">Row totals</dt>
            <dd className={cn("text-sm font-semibold tabular-nums", preview.netMismatches.length > 0 && "inline-flex items-center gap-1 text-ochre")}>
              {preview.netMismatches.length ? (
                <>
                  <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" /> {preview.netMismatches.length} rows don&rsquo;t add up
                </>
              ) : (
                "Profit + costs = net on every row"
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="import-new" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="import-new" className="type-card-title">
          New trades
        </h2>
        {toImport ? <TradesTable caption="Trades this import would add">{preview.fresh.map((t) => row(t))}</TradesTable> : <p className="type-label text-muted-foreground">Nothing new in this file.</p>}
        {preview.additions.length ? (
          <>
            <h3 className="type-label mt-2 text-muted-foreground">Trades already in with new closes</h3>
            <TradesTable caption="Trades already in the journal that gain closes">{preview.additions.map((a) => row(a.trade, `${a.newCloses} new`))}</TradesTable>
          </>
        ) : null}
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
          {pendingStops ? (
            <p className="type-label text-muted-foreground">
              {pendingStops} {pendingStops === 1 ? "trade has" : "trades have"} no initial stop yet and will import with the No stop flag.
            </p>
          ) : null}
          <Link href={first ? "/lab/import/first/done" : "/lab/import/done"} className={buttonVariants()}>
            Import {toImport} {toImport === 1 ? "trade" : "trades"}
          </Link>
        </div>
      </section>

      <details className="card-surface p-5">
        <summary className="type-card-title cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">Column mapping</summary>
        <p className="type-label mt-3 text-muted-foreground">Times in the file are cTrader server time and are converted to UK time. De-dupe is close by close: Position ID, close time and lots.</p>
        <div className="mt-3 grid gap-x-8 sm:grid-cols-2">
          {COLUMN_MAPPING.map((m) => (
            <div key={m.column} className="flex items-baseline justify-between gap-4 border-b border-border py-1.5 text-[13px]">
              <span className="font-mono">{m.column}</span>
              <span className={cn("text-right", m.field === "Not used" ? "text-muted-foreground" : undefined)}>{m.field}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}

/** Done: the counts, Undo import (the whole batch, confirmed first), and the way to the trades. */
export function ImportDone({ first = false }: { first?: boolean }) {
  const [state, setState] = useState<"done" | "confirm" | "undone">("done");
  const imported = first ? 12 : 1;
  const trades = `${imported} ${imported === 1 ? "trade" : "trades"}`;
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="import-done" className="card-surface flex max-w-2xl flex-col items-center gap-4 px-6 py-12 text-center">
        {state === "undone" ? <ColumnGlyph size={56} className="text-bronze" /> : <CircleCheck aria-hidden strokeWidth={1.5} className="size-10 text-laurel" />}
        <h2 id="import-done" className="type-card-title">
          {state === "undone" ? "Import undone" : `${trades} imported`}
        </h2>
        <p className="type-label text-muted-foreground">
          {state === "undone"
            ? "The batch is removed; nothing else changed."
            : first
              ? "6 imported with the No stop flag until their initial stop is entered on the trade page."
              : "19 Nov · EUR/USD short. 11 trades were already in the journal and were skipped."}
        </p>
        {state === "confirm" ? (
          <div role="group" aria-label="Confirm undo" className="flex flex-wrap items-center justify-center gap-2">
            <p className="type-label">Remove these {trades}?</p>
            <Button variant="outline" onClick={() => setState("undone")}>
              <Undo2 aria-hidden strokeWidth={1.5} /> Yes, undo import
            </Button>
            <Button variant="secondary" onClick={() => setState("done")}>
              Keep them
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-center gap-2">
            {state === "done" ? (
              <Button variant="secondary" onClick={() => setState("confirm")}>
                <Undo2 aria-hidden strokeWidth={1.5} /> Undo import
              </Button>
            ) : null}
            <Link href="/lab/trades/table" className={buttonVariants()}>
              Go to trades
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
