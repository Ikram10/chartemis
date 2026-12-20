import "server-only";
import { dateKeyIn } from "@chartemis/core";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { buildFilterSpec, type RangePreset } from "@/lib/analytics/filter-params";
import { loadDataset } from "@/lib/analytics/dataset";
import { CalendarDays } from "lucide-react";
import { loadSavedViews } from "@/lib/views/data";
import { screenOf } from "@/lib/views/types";
import { FilterBarPlaceholder, LiveFilterBar, LiveFilterChips, NoTradesPeriod } from "./live-filter-bar";


type Preset = Exclude<RangePreset, "custom">;

/** The dataset, or null on a failed read: the header must never take the page down. */
async function dataset(pathname: string) {
  try {
    return await loadDataset(pathname);
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

async function Controls({ pathname, defaultRange, noRange }: { pathname: string; defaultRange: Preset; noRange: boolean }) {
  const d = await dataset(pathname);
  if (!d)
    return (
      <span className="type-label inline-flex h-8 items-center gap-1.5 px-1 text-muted-foreground" role="status">
        <CalendarDays aria-hidden strokeWidth={1.5} className="size-4" /> Filters unavailable: reload the page
      </span>
    );
  // Before the first trade there is nothing to filter (3R-iv): the period as plain text.
  if (!d.trades.length) return <NoTradesPeriod />;
  const screen = screenOf(pathname);
  const views = screen ? { screen, initial: await loadSavedViews(screen) } : undefined;
  return <LiveFilterBar spec={buildFilterSpec(d.sources)} today={dateKeyIn(new Date(), d.timeZone)} defaultRange={defaultRange} noRange={noRange} views={views} />;
}

type ChipProps = { pathname: string; chipClassName?: string; chipButtonClassName?: string };

async function Chips({ pathname, ...targets }: ChipProps) {
  const d = await dataset(pathname);
  if (!d?.trades.length) return null;
  return <LiveFilterChips spec={buildFilterSpec(d.sources)} {...targets} />;
}

/** The header's live Filters and Date range (Phase 5A); the frame shows inert buttons until your options load. */
export function FilterControls({ pathname, defaultRange = "all", noRange = false }: { pathname: string; defaultRange?: Preset; noRange?: boolean }) {
  return (
    <Suspense fallback={<FilterBarPlaceholder />}>
      <Controls pathname={pathname} defaultRange={defaultRange} noRange={noRange} />
    </Suspense>
  );
}

export function FilterChips(props: ChipProps) {
  return (
    <Suspense fallback={null}>
      <Chips {...props} />
    </Suspense>
  );
}
