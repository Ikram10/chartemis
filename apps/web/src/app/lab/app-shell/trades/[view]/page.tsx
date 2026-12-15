import { notFound } from "next/navigation";
import { asksForFilters } from "@/lib/analytics/filter-params";
import { labEvidenceTrades } from "@/lab/reports-figures";
import { Suspense } from "react";
import { LabLiveTrades } from "./lab-live-trades";

/** N05: "Open in Trades" from an Evidence sheet filters the table (rule missed, a Mistakes tag), as /trades does. */
async function FilteredTable({ searchParams }: { searchParams: PageProps<"/lab/app-shell/trades/[view]">["searchParams"] }) {
  const query = await searchParams;
  return <LabLiveTrades view="table" only={asksForFilters(query) ? labEvidenceTrades(query).map((t) => t.id) : undefined} />;
}

export function generateStaticParams() {
  return [{ view: "day" }, { view: "week" }, { view: "table" }, { view: "week-mixed" }];
}

/** The real Day, Week and Table views (4B-iii-b-2; the table since V1.1 P1-12, F13) on the fixture month, through the same builder as the app. */
export default async function LabAppShellTrades({ params, searchParams }: PageProps<"/lab/app-shell/trades/[view]">) {
  const { view } = await params;
  // "week-mixed" (V1.2 P0-2): one future among the FX trades, so units and steps aren't added.
  if (view === "week-mixed") return <LabLiveTrades view="week" mixed />;
  if (view !== "day" && view !== "week" && view !== "table") notFound();
  if (view === "table")
    return (
      <Suspense fallback={<LabLiveTrades view="table" />}>
        <FilteredTable searchParams={searchParams} />
      </Suspense>
    );
  return <LabLiveTrades view={view} />;
}
