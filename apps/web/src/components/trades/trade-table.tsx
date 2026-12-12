"use client";

import { hasUnresolvedDataFlag } from "@/lab/notebook-data";
import { Check } from "lucide-react";
import Link from "next/link";
import { RValue } from "@/components/r-value";
import { resultOf } from "@/components/result-badge";
import { StarRating } from "@/components/star-rating";
import { FixtureTagChip as TagChip } from "@/lab/fixture-tag-chip";
import { Checkbox } from "@/components/ui/checkbox";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { unitFor, useViewMode } from "@/lib/view-mode";
import { amountOf } from "@/lab/fixtures";
import { labExecutionStarsFor } from "@/lab/execution-stars-fixtures";
import { inMode, type TradeRow } from "@/lab/trades-data";
import { rangeLabel, sideLabel } from "@/lib/format";

export const TRADE_COLUMNS = [
  { id: "date", label: "Date / time" },
  { id: "time", label: "Open time" },
  { id: "pair", label: "Pair" },
  { id: "side", label: "Side" },
  { id: "model", label: "Model" },
  { id: "setup", label: "Setup" },
  { id: "window", label: "Window" },
  { id: "net", label: "Net" },
  { id: "r", label: "R" },
  { id: "stars", label: "Rules kept" },
  { id: "tags", label: "Tags" },
  { id: "reviewed", label: "Reviewed" },
] as const;
export type ColumnId = (typeof TRADE_COLUMNS)[number]["id"];

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;
/** Model and setup have their own columns, and Execution Window and Session are derived, so they are not repeated as tags. */
const NOT_IN_TAGS = new Set(["model", "setups", "executionWindow", "session"]);

export interface TradeTableProps {
  readonly rows: readonly TradeRow[];
  readonly columns: readonly ColumnId[];
  readonly caption: string;
  /** Row selection for bulk actions (the Table view). */
  readonly selected?: ReadonlySet<string>;
  readonly onToggle?: (slug: string) => void;
  readonly onToggleAll?: () => void;
  readonly className?: string;
  /** In a day or week card: below `sm` only time, pair, net and rating show (V1.1 P0-8); the time link names the side. */
  readonly compact?: boolean;
}

const PHONE: ReadonlySet<ColumnId> = new Set(["date", "time", "pair", "net", "stars"]);

/**
 * The trade table of the Trades page (design-direction §2.3): 40px rows; the first cell links to
 * the trade page. R is net with a flag when missing; Execution Window is derived from the open time.
 */
export function TradeTable({ rows, columns, caption, selected, onToggle, onToggleAll, className, compact = false }: TradeTableProps) {
  const ph = (id: ColumnId) => (compact && !PHONE.has(id) ? "max-sm:hidden" : undefined);
  const mode = useViewMode((s) => s.mode);
  const unit = unitFor(mode);
  // In R mode the net column already is R (with its No stop flag), so the R column is not repeated.
  const show = new Set(mode === "r" ? columns.filter((c) => c !== "r") : columns);
  const allSelected = selected ? rows.length > 0 && rows.every((r) => selected.has(r.slug)) : false;
  const label = (id: ColumnId) =>
    id === "net" && mode === "pips" ? "Gross pips" : id === "net" && mode === "r" ? "Net R" : TRADE_COLUMNS.find((c) => c.id === id)!.label;
  const right = (id: ColumnId) => id === "net" || id === "r";

  return (
    <Table className={cn("text-[13px]", className)}>
      <caption className="sr-only">{caption}</caption>
      <TableHeader>
        <TableRow>
          {selected ? (
            <TableHead className="w-10">
              <Checkbox aria-label="Select all trades" checked={allSelected} onCheckedChange={() => onToggleAll?.()} />
            </TableHead>
          ) : null}
          {TRADE_COLUMNS.filter((c) => show.has(c.id)).map((c) => (
            <TableHead key={c.id} className={cn("type-micro text-muted-foreground", right(c.id) && "text-right", ph(c.id))}>
              {label(c.id)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ fixture: t, page, slug }) => {
          const tone = TONE[resultOf(t.r)];
          const href = `/lab/trade/${slug}`;
          const name = `${t.pair} ${t.direction.toLowerCase()}, ${t.day} ${t.time}`;
          // Mistakes first, so a truncated cell never hides one.
          const tags = page.tags
            .filter((tag) => !NOT_IN_TAGS.has(tag.category))
            .sort((a, b) => Number(b.category === "mistakes") - Number(a.category === "mistakes"));
          return (
            <TableRow key={slug} className="h-10" data-state={selected?.has(slug) ? "selected" : undefined}>
              {selected ? (
                <TableCell>
                  <Checkbox aria-label={`Select ${name}`} checked={selected.has(slug)} onCheckedChange={() => onToggle?.(slug)} />
                </TableCell>
              ) : null}
              {show.has("date") ? (
                <TableCell className="tabular-nums">
                  <Link href={href} className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {t.day} · {t.time}
                  </Link>
                </TableCell>
              ) : null}
              {show.has("time") ? (
                <TableCell className="tabular-nums">
                  <Link
                    href={href}
                    aria-label={`Open ${name}`}
                    className="rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t.time}
                  </Link>
                </TableCell>
              ) : null}
              {show.has("pair") ? <TableCell>{t.pair}</TableCell> : null}
              {show.has("side") ? <TableCell className={ph("side")}>{sideLabel(t.direction)}</TableCell> : null}
              {show.has("model") ? <TableCell className={ph("model")}>{t.model}</TableCell> : null}
              {show.has("setup") ? (
                <TableCell className={ph("setup")}>
                  <TagChip category="setups" value={t.setup} />
                </TableCell>
              ) : null}
              {show.has("window") ? <TableCell className={cn("whitespace-nowrap tabular-nums", ph("window"))}>{rangeLabel(t.window)}</TableCell> : null}
              {show.has("net") ? (
                <TableCell className={cn("text-right font-medium tabular-nums", unit.masked ? undefined : tone)}>
                  {mode === "r" ? <RValue value={page.rResult} /> : unit.full(inMode(amountOf(t), mode))}
                </TableCell>
              ) : null}
              {show.has("r") ? (
                <TableCell className={cn("text-right", ph("r"))}>
                  <RValue value={page.rResult} />
                </TableCell>
              ) : null}
              {show.has("stars") ? (
                <TableCell>
                  <StarRating
                    grades={page.grades}
                    passMark={page.passMark}
                    automaticFail={page.autoFail !== null}
                    dataFlag={hasUnresolvedDataFlag(page)}
                    executionStars={labExecutionStarsFor(t.openedAt.slice(0, 10))}
                    quietUnreviewed={show.has("reviewed")}
                  />
                </TableCell>
              ) : null}
              {show.has("tags") ? (
                <TableCell className={ph("tags")}>
                  <span className="flex items-center gap-1">
                    {tags.slice(0, 1).map((tag) => (
                      <TagChip key={`${tag.category}-${tag.value}`} category={tag.category} value={tag.value} />
                    ))}
                    {tags.length > 1 ? (
                      <Tooltip>
                        <TooltipTrigger
                          aria-label={`${tags.length - 1} more: ${tags.slice(1).map((t) => t.value).join(", ")}`}
                          className="type-label rounded-sm px-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          +{tags.length - 1}
                        </TooltipTrigger>
                        <TooltipContent>{tags.slice(1).map((t) => t.value).join(" · ")}</TooltipContent>
                      </Tooltip>
                    ) : null}
                    {tags.length === 0 ? <span className="type-label text-muted-foreground">None</span> : null}
                  </span>
                </TableCell>
              ) : null}
              {show.has("reviewed") ? (
                <TableCell className={ph("reviewed")}>
                  {t.reviewed ? (
                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                      <Check aria-hidden strokeWidth={1.5} className="size-4" /> Yes
                    </span>
                  ) : (
                    <span className="type-label text-muted-foreground">Not yet</span>
                  )}
                </TableCell>
              ) : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
