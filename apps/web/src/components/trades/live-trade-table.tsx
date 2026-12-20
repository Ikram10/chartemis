"use client";

import { instrumentWords, type Instrument } from "@chartemis/core";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { NoStopFlag } from "@/components/flags";
import { usePageSteps } from "@/components/steps-context";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatR, pairLabel, rangeLabel, roundTo } from "@/lib/format";
import { noStopReason, type TradeListRow } from "@/lib/trades/mapping";
import {
  DEFAULT_PAGE_SIZE,
  DEFAULT_SORT,
  filterTradeRows,
  PAGE_SIZES,
  paginateRows,
  sortTradeRows,
  type PageSize,
  type TradeSort,
  type TradeSortColumn,
} from "@/lib/trades/table-view";
import { cn } from "@/lib/utils";
import { formatMoney, grossStepsLabel, MASK, stepsUnit, unitFor, useShownMode, type ViewMode } from "@/lib/view-mode";
import { ExecutionStarsDisplay } from "@/components/grade-mark";
import { ExportCsvButton } from "./export-csv";
import { RatingCell } from "./rating-cell";
import { TradesTableBar } from "./trades-table-bar";

/**
 * The Trades table on real trades (design-direction §2.3, Phase 4B-i, P1-5): sortable columns,
 * unit-aware Net column ($, %, gross pips/ticks, privacy mask), R net of costs, row-click
 * navigation without underlined symbol links, and direct Grade links on ungraded live rows.
 */
export { pairLabel } from "@/lib/format";

function SortHeader({
  label,
  column,
  sort,
  onSort,
  align = "left",
  className,
}: {
  label: string;
  column: TradeSortColumn;
  sort?: TradeSort;
  onSort?: (col: TradeSortColumn) => void;
  align?: "left" | "right";
  className?: string;
}) {
  if (!sort || !onSort) {
    return (
      <TableHead className={cn("type-micro text-muted-foreground", align === "right" && "text-right", className)}>
        {label}
      </TableHead>
    );
  }
  const active = sort.column === column;
  const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : "none";
  const Icon = active ? (sort.direction === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TableHead aria-sort={ariaSort} className={cn("type-micro text-muted-foreground", align === "right" && "text-right", className)}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm outline-none transition-colors duration-(--duration-ui) hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
          align === "right" && "ml-auto flex-row-reverse",
          active && "text-foreground",
        )}
      >
        <span>{label}</span>
        <Icon aria-hidden strokeWidth={1.75} className={cn("size-3", active ? "text-foreground" : "opacity-50")} />
      </button>
    </TableHead>
  );
}

/** Shared trade-row net formatter (currency, %, gross pips/ticks, privacy mask) used by both default and S2A tables. */
function formatTradeNet(
  t: TradeListRow,
  mode: ViewMode,
  currencyOf: Readonly<Record<string, string>>,
  startBalanceOf: Readonly<Record<string, number>> | undefined,
  pageStep: Instrument["stepName"] | null,
): { netText: string; netTone: string } {
  const symbol = CURRENCY_SYMBOL[(currencyOf[t.accountId] ?? "USD") as keyof typeof CURRENCY_SYMBOL] ?? "";
  const base = startBalanceOf?.[t.accountId];
  if (mode === "privacy") {
    return { netText: t.net === null ? "—" : MASK, netTone: "" };
  }
  if (mode === "pips") {
    if (t.pips === null) return { netText: "—", netTone: "" };
    const rowSteps = t.stepName
      ? instrumentWords({ stepName: t.stepName as Instrument["stepName"] }).steps
      : (pageStep ?? "pips");
    const rounded = roundTo(t.pips, 1);
    return {
      netText: stepsUnit(rowSteps).full(t.pips),
      netTone: rounded > 0 ? "text-laurel" : rounded < 0 ? "text-terracotta" : "",
    };
  }
  if (mode === "percent") {
    if (t.net === null || !base || base <= 0) return { netText: "—", netTone: "" };
    const pct = (t.net / base) * 100;
    return {
      netText: unitFor("percent").full(pct),
      netTone: t.result === "win" ? "text-laurel" : t.result === "loss" ? "text-terracotta" : "",
    };
  }
  return {
    netText: t.net === null ? "—" : formatMoney(t.net, symbol),
    netTone: t.result === "win" ? "text-laurel" : t.result === "loss" ? "text-terracotta" : "",
  };
}

export function LiveTradeTable({
  rows,
  timeZone,
  currencyOf,
  startBalanceOf,
  opened = "date-time",
  bare = false,
  sort,
  onSort,
  tradeBasePath = "/trades",
  gradeBasePath = "/grade",
  tradeHref,
  gradeHref,
  premiumWeek = false,
  premiumPeriod,
}: {
  rows: readonly TradeListRow[];
  timeZone: string;
  currencyOf: Readonly<Record<string, string>>;
  startBalanceOf?: Readonly<Record<string, number>>;
  /** Inside a day card the date is in the heading, so the time alone; in a week card, day and time. */
  opened?: "date-time" | "day-time" | "time";
  /** Inside a card: no surface of its own. */
  bare?: boolean;
  /** Optional sort state & callback for clickable column headers. */
  sort?: TradeSort;
  onSort?: (column: TradeSortColumn) => void;
  tradeBasePath?: string;
  gradeBasePath?: string;
  /** Optional per-row trade detail destination resolver (e.g. lab fixture slugs; null renders plain text). */
  tradeHref?: (row: TradeListRow) => string | null;
  /** Optional per-row grading destination resolver (e.g. lab fixture slugs; null renders non-interactive text). */
  gradeHref?: (row: TradeListRow) => string | null;
  /** Opt-in S2A premium Trades Week embedded records styling (lab preview only). */
  premiumWeek?: boolean;
  /** Opt-in S2A/S2B shared premium embedded records styling (lab preview only). */
  premiumPeriod?: "s2a" | "s2b";
}) {
  const router = useRouter();
  const mode = useShownMode(false);
  const pageSteps = usePageSteps();
  // In a day or week card on a phone: time, pair (its link names the side), rating and Net R, with no sideways scroll (V1.1 P0-8).
  const ph = bare ? "max-sm:hidden" : undefined;
  const when = new Intl.DateTimeFormat(
    "en-GB",
    opened === "time"
      ? { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
      : opened === "day-time"
        ? { timeZone, weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }
        : { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  );

  const netHeader =
    mode === "percent"
      ? "Net %"
      : mode === "pips"
        ? pageSteps.step
          ? grossStepsLabel(pageSteps.step)
          : "Gross steps"
        : "Net";

  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, href: string) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("a, button, input, select, textarea, [role='button']")) return;
    if (typeof window !== "undefined" && window.getSelection()?.toString()) return;
    router.push(href as Route);
  };

  const premiumVariant = premiumPeriod ?? (premiumWeek ? "s2a" : null);

  if (premiumVariant) {
    const isDay = premiumVariant === "s2b";
    const resolveTradeHref = (t: TradeListRow) => (tradeHref ? tradeHref(t) : `${tradeBasePath}/${t.id}`);
    const resolveGradeHref = (t: TradeListRow) => (gradeHref ? gradeHref(t) : `${gradeBasePath}/${t.id}`);

    const renderR = (t: TradeListRow) =>
      t.r !== null ? (
        <span className={cn("font-semibold tabular-nums", t.result === "win" ? "text-laurel" : t.result === "loss" ? "text-terracotta" : "text-muted-foreground")}>
          {formatR(t.r)}
        </span>
      ) : t.rStatus === "missed" ? (
        <span className="text-muted-foreground">—</span>
      ) : t.rStatus === "no-pip-value" ? (
        <span className="type-label text-warn">Needs a pip value</span>
      ) : (
        <NoStopFlag reason={noStopReason(t.rStatus, t.stop, t.entry)} />
      );

    return (
      <div
        data-trades-week-records={isDay ? undefined : "s2a"}
        data-trades-day-records={isDay ? "s2b" : undefined}
        className="min-w-0"
      >
        {/* Container-width < 800px (phones, tablets, 1024px, 1280px expanded): labelled records keep ALL 9 fields visible with zero internal horizontal scroll. */}
        <ul
          data-trades-week-cards={isDay ? undefined : "s2a"}
          data-trades-day-cards={isDay ? "s2b" : undefined}
          className="flex flex-col gap-2.5 @[800px]:hidden"
          aria-label={`Your trades. Times in ${timeZone}.`}
        >
          {rows.map((t) => {
            const { netText, netTone } = formatTradeNet(t, mode, currencyOf, startBalanceOf, pageSteps.step);
            const href = resolveTradeHref(t);
            const gHref = resolveGradeHref(t);
            const openedText = when.format(new Date(t.openedAt));
            const execStars = t.rating?.executionStars ?? null;
            return (
              <li key={t.id} className="rounded-md border border-hairline bg-raised/40 p-3">
                <div className="flex items-center justify-between gap-2 border-b border-hairline pb-2">
                  <div className="flex items-center gap-2">
                    {href ? (
                      <Link
                        href={href as Route}
                        data-row-link
                        className="inline-flex min-h-11 min-w-11 items-center rounded-sm text-sm font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`${pairLabel(t.symbol)} ${t.direction === "long" ? "long" : "short"}, opened ${openedText}: open the trade`}
                      >
                        {pairLabel(t.symbol)}
                      </Link>
                    ) : (
                      <span className="inline-flex min-h-11 items-center text-sm font-semibold text-foreground">
                        {pairLabel(t.symbol)}
                      </span>
                    )}
                    <span className="type-label font-normal text-muted-foreground">{t.direction === "long" ? "Long" : "Short"}</span>
                  </div>
                  <div className="text-right text-sm tabular-nums">{renderR(t)}</div>
                </div>
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs @[520px]:grid-cols-3">
                  <div className="flex flex-col gap-0.5">
                    <dt className="type-micro text-muted-foreground">Opened</dt>
                    <dd className="tabular-nums text-foreground">{openedText}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5 max-@[519.98px]:text-right">
                    <dt className="type-micro text-muted-foreground">{netHeader}</dt>
                    <dd className={cn("font-medium tabular-nums", netTone || "text-foreground")}>{netText}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5 @[520px]:text-right">
                    <dt className="type-micro text-muted-foreground">Window</dt>
                    <dd className="text-muted-foreground">{t.window ? rangeLabel(t.window) : "—"}</dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="type-micro text-muted-foreground">Model</dt>
                    <dd className="text-foreground">
                      {t.modelName ?? <span className="text-muted-foreground">No model</span>}
                      {t.discretionary ? <span className="text-muted-foreground"> · Discretionary</span> : null}
                      {t.tradeType === "missed" ? <span className="text-muted-foreground"> · Missed</span> : null}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="type-micro text-muted-foreground">Rules kept</dt>
                    <dd className="flex min-h-11 items-center">
                      <RatingCell
                        t={t}
                        hideExecutionStars
                        gradeBasePath={gradeBasePath}
                        gradeHref={gHref ?? undefined}
                        linkUngraded={gHref !== null}
                        gradeLinkClassName="min-h-11 min-w-11 justify-center px-2 -ml-2"
                      />
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5 max-@[519.98px]:items-end max-@[519.98px]:text-right @[520px]:items-end @[520px]:text-right">
                    <dt className="type-micro text-muted-foreground">Execution</dt>
                    <dd className="flex min-h-11 items-center justify-end">
                      {typeof execStars === "number" ? (
                        <ExecutionStarsDisplay stars={execStars} size="sm" />
                      ) : (
                        <span className="type-label text-muted-foreground">—</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>

        {/* Container-width >= 800px (1440px–5120px desktop): full 9-column table with 36px raised header, 44px rows, and zero hidden columns or horizontal scroll. */}
        <div
          data-trades-week-table={isDay ? undefined : "s2a"}
          data-trades-day-table={isDay ? "s2b" : undefined}
          className="hidden overflow-x-auto rounded-md border border-hairline @[800px]:block"
        >
          <Table className="text-[13px]">
            <caption className="sr-only">Your trades. Times in {timeZone}.</caption>
            <TableHeader className="bg-raised/80 [&_tr]:border-b [&_tr]:border-hairline">
              <TableRow className="h-9 hover:bg-transparent">
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground first:pl-3">Opened</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground">Pair</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground">Side</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground">Model</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground">Window</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground">Rules kept</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-muted-foreground">Execution</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-right text-muted-foreground">{netHeader}</TableHead>
                <TableHead className="type-label h-9 px-2.5 text-right text-muted-foreground last:pr-3">Net R</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="[&_tr]:border-hairline">
              {rows.map((t) => {
                const { netText, netTone } = formatTradeNet(t, mode, currencyOf, startBalanceOf, pageSteps.step);
                const href = resolveTradeHref(t);
                const gHref = resolveGradeHref(t);
                const openedText = when.format(new Date(t.openedAt));
                const execStars = t.rating?.executionStars ?? null;
                return (
                  <TableRow
                    key={t.id}
                    onClick={href ? (e) => onRowClick(e, href) : undefined}
                    className={cn(
                      "h-11 transition-colors duration-(--duration-ui) hover:bg-(--ct-state-hover) has-[a:focus-visible]:bg-(--ct-state-selected) has-[a:focus-visible]:shadow-[inset_2px_0_0_var(--color-foreground)]",
                      href && "cursor-pointer",
                    )}
                  >
                    <TableCell className="whitespace-nowrap px-2.5 tabular-nums text-muted-foreground first:pl-3">{openedText}</TableCell>
                    <TableCell className="whitespace-nowrap px-2.5 font-medium">
                      {href ? (
                        <Link
                          href={href as Route}
                          data-row-link
                          className="inline-flex items-center rounded-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                          aria-label={`${pairLabel(t.symbol)} ${t.direction === "long" ? "long" : "short"}, opened ${openedText}: open the trade`}
                        >
                          {pairLabel(t.symbol)}
                        </Link>
                      ) : (
                        <span className="text-foreground">{pairLabel(t.symbol)}</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-2.5">{t.direction === "long" ? "Long" : "Short"}</TableCell>
                    <TableCell className="whitespace-nowrap px-2.5">
                      {t.modelName ?? <span className="text-muted-foreground">No model</span>}
                      {t.discretionary ? <span className="type-label ml-1.5 text-muted-foreground">· Discretionary</span> : null}
                      {t.tradeType === "missed" ? <span className="type-label ml-1.5 text-muted-foreground">· Missed</span> : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-2.5 text-muted-foreground">{t.window ? rangeLabel(t.window) : "—"}</TableCell>
                    <TableCell className="whitespace-nowrap px-2.5">
                      <RatingCell
                        t={t}
                        hideExecutionStars
                        gradeBasePath={gradeBasePath}
                        gradeHref={gHref ?? undefined}
                        linkUngraded={gHref !== null}
                        gradeLinkClassName="pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:justify-center"
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap px-2.5">
                      {typeof execStars === "number" ? (
                        <ExecutionStarsDisplay stars={execStars} size="sm" />
                      ) : (
                        <span className="type-label text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className={cn("whitespace-nowrap px-2.5 text-right tabular-nums", netTone)}>{netText}</TableCell>
                    <TableCell className="whitespace-nowrap px-2.5 text-right last:pr-3">{renderR(t)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("overflow-x-auto", !bare && "card-surface p-2")}>
      <Table className="text-[13px]">
        <caption className="sr-only">Your trades. Times in {timeZone}.</caption>
        <TableHeader>
          <TableRow>
            <SortHeader label="Opened" column="opened" sort={sort} onSort={onSort} />
            <SortHeader label="Pair" column="pair" sort={sort} onSort={onSort} />
            <SortHeader label="Side" column="side" sort={sort} onSort={onSort} className={ph} />
            <SortHeader label="Model" column="model" sort={sort} onSort={onSort} className={ph} />
            <TableHead className={cn("type-micro text-muted-foreground", ph)}>Window</TableHead>
            <SortHeader label="Rules kept" column="rating" sort={sort} onSort={onSort} />
            <SortHeader label={netHeader} column="net" sort={sort} onSort={onSort} align="right" className={ph} />
            <SortHeader label="Net R" column="r" sort={sort} onSort={onSort} align="right" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((t) => {
            const href = tradeHref ? tradeHref(t) : `${tradeBasePath}/${t.id}`;
            const gHref = gradeHref ? gradeHref(t) : `${gradeBasePath}/${t.id}`;
            const { netText, netTone } = formatTradeNet(t, mode, currencyOf, startBalanceOf, pageSteps.step);

            return (
              <TableRow
                key={t.id}
                onClick={href ? (e) => onRowClick(e, href) : undefined}
                className={cn(
                  "h-10 transition-colors duration-(--duration-ui) hover:bg-raised/60 has-[a:focus-visible]:bg-raised has-[a:focus-visible]:shadow-[inset_2px_0_0_var(--color-foreground)]",
                  href && "cursor-pointer",
                )}
              >
                <TableCell className="tabular-nums">{when.format(new Date(t.openedAt))}</TableCell>
                <TableCell className="font-medium">
                  {href ? (
                    <Link
                      href={href as Route}
                      data-row-link
                      className="rounded-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={`${pairLabel(t.symbol)} ${t.direction === "long" ? "long" : "short"}, opened ${when.format(new Date(t.openedAt))}: open the trade`}
                    >
                      {pairLabel(t.symbol)}
                    </Link>
                  ) : (
                    <span className="text-foreground">{pairLabel(t.symbol)}</span>
                  )}
                </TableCell>
                <TableCell className={ph}>{t.direction === "long" ? "Long" : "Short"}</TableCell>
                <TableCell className={ph}>
                  {t.modelName ?? <span className="text-muted-foreground">No model</span>}
                  {t.discretionary ? <span className="type-label ml-1.5 text-muted-foreground">· Discretionary</span> : null}
                  {t.tradeType === "missed" ? <span className="type-label ml-1.5 text-muted-foreground">· Missed</span> : null}
                </TableCell>
                <TableCell className={cn("text-muted-foreground", ph)}>{t.window ? rangeLabel(t.window) : "—"}</TableCell>
                <TableCell>
                  <RatingCell t={t} gradeBasePath={gradeBasePath} gradeHref={gHref ?? undefined} linkUngraded={gHref !== null} />
                </TableCell>
                <TableCell className={cn("text-right tabular-nums", ph, netTone)}>{netText}</TableCell>
                <TableCell className="text-right">
                  {t.r !== null ? (
                    <span className={cn("font-medium tabular-nums", t.result === "win" ? "text-laurel" : t.result === "loss" ? "text-terracotta" : "text-muted-foreground")}>
                      {formatR(t.r)}
                    </span>
                  ) : t.rStatus === "missed" ? (
                    <span className="text-muted-foreground">—</span>
                  ) : t.rStatus === "no-pip-value" ? (
                    <span className="type-label text-warn">Needs a pip value</span>
                  ) : (
                    <NoStopFlag reason={noStopReason(t.rStatus, t.stop, t.entry)} />
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * Full interactive Trades table view (P1-5): summary bar, symbol/model/note quick search, clickable
 * column sorting, pagination (25/50/100 rows), and CSV export matching the active search.
 */
export function LiveTradesPanel({
  rows,
  timeZone,
  currencyOf,
  startBalanceOf,
  countLabel,
  notice,
  tradeBasePath = "/trades",
  gradeBasePath = "/grade",
}: {
  rows: readonly TradeListRow[];
  timeZone: string;
  currencyOf: Readonly<Record<string, string>>;
  startBalanceOf?: Readonly<Record<string, number>>;
  countLabel?: string;
  notice?: ReactNode;
  tradeBasePath?: string;
  gradeBasePath?: string;
}) {
  const mode = useShownMode(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<TradeSort>(DEFAULT_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);

  const filtered = useMemo(() => filterTradeRows(rows, query), [rows, query]);
  const sorted = useMemo(() => sortTradeRows(filtered, sort, mode, startBalanceOf), [filtered, sort, mode, startBalanceOf]);
  const paged = useMemo(() => paginateRows(sorted, page, pageSize), [sorted, page, pageSize]);

  const toggleSort = (column: TradeSortColumn) => {
    setPage(1);
    setSort((prev) =>
      prev.column === column
        ? { column, direction: prev.direction === "desc" ? "asc" : "desc" }
        : { column, direction: column === "pair" || column === "side" || column === "model" ? "asc" : "desc" },
    );
  };

  const sizeItems = PAGE_SIZES.map((n) => ({ value: String(n), label: `${n} per page` }));

  return (
    <div className="flex flex-col gap-3">
      <TradesTableBar
        currencyOf={currencyOf}
        startBalanceOf={startBalanceOf}
        rows={sorted}
        countLabel={query.trim() ? `${sorted.length} of ${rows.length} matching` : countLabel}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56 max-sm:w-full">
              <Search aria-hidden strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                aria-label="Search trades by symbol, model, tag, or note"
                placeholder="Search pair, model, or note…"
                className="h-8 pr-7 pl-8 text-[13px]"
              />
              {query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X aria-hidden strokeWidth={1.75} className="size-3.5" />
                </button>
              ) : null}
            </div>
            <ExportCsvButton rows={sorted} timeZone={timeZone} currencyOf={currencyOf} />
          </div>
        }
      />

      {notice}

      {sorted.length ? (
        <>
          <LiveTradeTable
            rows={paged.items}
            timeZone={timeZone}
            currencyOf={currencyOf}
            startBalanceOf={startBalanceOf}
            sort={sort}
            onSort={toggleSort}
            tradeBasePath={tradeBasePath}
            gradeBasePath={gradeBasePath}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="type-label text-muted-foreground tabular-nums" role="status">
              Showing {paged.start}–{paged.end} of {paged.total} {paged.total === 1 ? "trade" : "trades"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                items={sizeItems}
                value={String(pageSize)}
                onValueChange={(v) => {
                  if (!v) return;
                  setPageSize(Number(v) as PageSize);
                  setPage(1);
                }}
              >
                <SelectTrigger aria-label="Rows per page" className="h-8 w-32 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {sizeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={paged.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                >
                  <ChevronLeft aria-hidden strokeWidth={1.5} className="size-3.5" />
                  Prev
                </Button>
                <span className="type-label px-2 text-muted-foreground tabular-nums">
                  Page {paged.page} of {paged.pageCount}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={paged.page >= paged.pageCount}
                  onClick={() => setPage((p) => Math.min(paged.pageCount, p + 1))}
                  aria-label="Next page"
                >
                  Next
                  <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5" />
                </Button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="card-surface flex flex-col items-start gap-2 p-6">
          <p className="type-body font-medium">No trades match “{query.trim()}”.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setQuery("");
              setPage(1);
            }}
          >
            Clear search
          </Button>
        </div>
      )}
    </div>
  );
}

/** No trades yet: one next step. */
export function NoTrades({ canAdd }: { canAdd: boolean }) {
  return (
    <div className="card-surface flex flex-col items-start gap-3 p-6">
      <h2 className="type-card-title">No trades yet</h2>
      <p className="type-body text-muted-foreground">
        {canAdd ? "Import a cTrader history export, or add your first trade by hand." : "Add an account and your instruments first, then add a trade."}
      </p>
      <Link href={(canAdd ? "/import" : "/settings/accounts") as Route} className={buttonVariants()}>
        {canAdd ? "Import trades" : "Add an account"}
      </Link>
    </div>
  );
}
