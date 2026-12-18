"use client";

import { ChevronLeft, ChevronRight, Columns3, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { averagesIn } from "@/lab/dashboard-data";
import { inMode, periodStats, type TradeRow } from "@/lab/trades-data";
import { TRADE_COLUMNS, TradeTable, type ColumnId } from "./trade-table";
import { formatRatio, toneOf } from "./trades-parts";

const PAGE_SIZE = 25;
const DEFAULT_COLUMNS: readonly ColumnId[] = ["date", "pair", "side", "model", "setup", "window", "net", "r", "stars", "tags", "reviewed"];
/** Every table column except the day card's time-only one, which the date column covers here. */
const CHOOSABLE = TRADE_COLUMNS.filter((c) => c.id !== "time");

function Summary({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="type-label text-muted-foreground">{label}</dt>
      <dd className="text-sm font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * The Table view (design-direction §2.3; not captured, so built to the fallback): a summary strip
 * whose net is the screen's one hero, then the dense trade table with a column chooser, row
 * selection with bulk actions, and pagination.
 */
export function TradesTableView({ rows, columnsOpen = false }: { rows: readonly TradeRow[]; columnsOpen?: boolean }) {
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  const [columns, setColumns] = useState<readonly ColumnId[]>(DEFAULT_COLUMNS);
  const [chooserOpen, setChooserOpen] = useState(columnsOpen);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const stats = periodStats(rows.map((r) => r.fixture));
  // In the mode's unit and masked in privacy, like the Dashboard's Avg win / avg loss.
  const avg = averagesIn(mode, rows.map((r) => r.fixture));
  const page = rows.slice(0, PAGE_SIZE);

  const toggle = (slug: string) =>
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  const toggleAll = () => setSelected((s) => (page.every((r) => s.has(r.slug)) ? new Set() : new Set(page.map((r) => r.slug))));
  const toggleColumn = (id: ColumnId) =>
    setColumns((cols) => (cols.includes(id) ? cols.filter((c) => c !== id) : DEFAULT_COLUMNS.filter((c) => c === id || cols.includes(c))));

  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="trades-summary" className="card-surface flex flex-wrap items-end gap-x-10 gap-y-4 p-5">
        <div className="flex flex-col gap-1">
          <h2 id="trades-summary" className="type-label text-muted-foreground">
            {unit.netName === "gross pips" ? "Gross pips" : "Net result"} · Nov 2026
          </h2>
          <p className={cn("type-kpi-hero tabular-nums", unit.masked ? undefined : toneOf(stats.net.r))}>{unit.full(inMode(stats.net, mode))}</p>
        </div>
        <dl className="flex flex-wrap gap-x-10 gap-y-3 pb-1.5">
          <Summary label="Trades">{stats.trades}</Summary>
          <Summary label="Win rate">
            {Math.round(stats.winRatePct)}%
            <span className="type-label ml-1.5 font-normal text-muted-foreground">
              {stats.wins} W · {stats.breakevens} BE · {stats.losses} L
            </span>
          </Summary>
          <Summary label="Profit factor">{stats.profitFactor === null ? "—" : formatRatio(stats.profitFactor)}</Summary>
          <Summary label="Avg win / avg loss">
            <span className={unit.masked ? undefined : "text-laurel"}>{unit.full(avg.win)}</span> /{" "}
            <span className={unit.masked ? undefined : "text-terracotta"}>{unit.full(-avg.loss)}</span>
          </Summary>
        </dl>
      </section>

      <section aria-labelledby="trades-table" className="card-surface flex flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="trades-table" className="type-card-title">
            All trades
          </h2>
          {selected.size ? (
            <div role="group" aria-label="Bulk actions" className="flex items-center gap-2 rounded-md bg-raised py-1 pr-1 pl-3">
              <span className="type-label tabular-nums">{selected.size} selected</span>
              <Button variant="secondary" size="sm" className="bg-surface">
                Mark as reviewed
              </Button>
              <Button variant="outline" size="sm" disabled aria-label="Delete selected trades (not in the lab)">
                <Trash2 aria-hidden strokeWidth={1.5} /> Delete
              </Button>
            </div>
          ) : null}
          <Popover open={chooserOpen} onOpenChange={setChooserOpen}>
            <PopoverTrigger render={<Button variant="secondary" size="sm" className="ml-auto" />}>
              <Columns3 aria-hidden strokeWidth={1.5} /> Columns
            </PopoverTrigger>
            <PopoverContent align="end" className="w-56 p-2">
              <fieldset className="flex flex-col">
                <legend className="type-micro px-2 pb-1 text-muted-foreground">Show columns</legend>
                {CHOOSABLE.map((c) => {
                  // In R mode the Net column is R, so the separate R column is not shown.
                  const merged = c.id === "r" && mode === "r";
                  return (
                    <label
                      key={c.id}
                      className={cn("flex min-h-8 items-center gap-2.5 rounded-sm px-2 text-sm", merged ? "text-muted-foreground" : "cursor-pointer hover:bg-raised")}
                    >
                      <Checkbox aria-label={c.label} disabled={merged} checked={columns.includes(c.id)} onCheckedChange={() => toggleColumn(c.id)} />
                      <span className="flex flex-col py-1">
                        {c.id === "net" && mode === "pips" ? "Gross pips" : c.id === "net" && mode === "r" ? "Net R" : c.label}
                        {merged ? <span className="type-micro">Net is R in this mode</span> : null}
                      </span>
                    </label>
                  );
                })}
              </fieldset>
            </PopoverContent>
          </Popover>
        </div>

        <div className="overflow-x-auto">
          <TradeTable
            rows={page}
            columns={columns}
            caption="Every trade in Nov 2026, newest first"
            selected={selected}
            onToggle={toggle}
            onToggleAll={toggleAll}
          />
        </div>

        <nav aria-label="Pages" className="flex items-center justify-end gap-2 in-data-[design=premium]:max-sm:gap-4 in-data-[design=premium]:sm:pointer-coarse:gap-5">
          <p className="type-label text-muted-foreground tabular-nums">
            1–{page.length} of {rows.length}
          </p>
          <Button variant="ghost" size="icon-sm" aria-label="Previous page" disabled>
            <ChevronLeft aria-hidden strokeWidth={1.5} />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Next page" disabled={rows.length <= PAGE_SIZE}>
            <ChevronRight aria-hidden strokeWidth={1.5} />
          </Button>
        </nav>
      </section>
    </div>
  );
}
