import { notFound } from "next/navigation";
import { asksForFilters, carriedQuery } from "@/lib/analytics/filter-params";
import { labEvidenceView } from "@/lab/evidence-data";
import { labEvidenceTrades } from "@/lab/reports-figures";
import { Suspense } from "react";
import { LabLiveTrades } from "./lab-live-trades";

/**
 * N05: "Open in Trades" from an Evidence sheet sends the page's filters and dates plus `evidence=`. The
 * table lists exactly the sheet's trades: the evidence worked out on those filters, so the two always
 * intersect and never widen (an unknown evidence id lists nothing).
 */
async function FilteredTable({ searchParams }: { searchParams: PageProps<"/lab/app-shell/trades/[view]">["searchParams"] }) {
  const query = await searchParams;
  if (query.evidence !== undefined) {
    const view = labEvidenceView(query);
    const rest = carriedQuery(query);
    const design = Array.isArray(query.design) ? query.design[0] : query.design;
    const clearParams = new URLSearchParams(rest);
    if (design === "premium") clearParams.set("design", "premium");
    const clearQuery = clearParams.toString();
    return (
      <LabLiveTrades
        view="table"
        only={view ? view.evidence.rows.map((r) => r.id) : []}
        subject={{
          name: view ? `${view.context.replace(/ · (rule cost|difference vs clean)$/, "")}: ${view.name}` : "Unknown figure",
          clearHref: `/lab/app-shell/trades/table${clearQuery ? `?${clearQuery}` : ""}`,
        }}
      />
    );
  }
  return <LabLiveTrades view="table" only={asksForFilters(query) ? labEvidenceTrades(query).map((t) => t.id) : undefined} />;
}

export function generateStaticParams() {
  return [
    { view: "day" },
    { view: "week" },
    { view: "table" },
    { view: "week-mixed" },
    { view: "week-states" },
    { view: "week-mixed-currencies" },
    { view: "day-states" },
    { view: "day-mixed-currencies" },
    { view: "table-mixed" },
    { view: "table-states" },
    { view: "table-mixed-currencies" },
  ];
}

/** The real Day, Week and Table views (4B-iii-b-2; the table since V1.1 P1-12, F13) on the fixture month, through the same builder as the app. */
export default async function LabAppShellTrades({ params, searchParams }: PageProps<"/lab/app-shell/trades/[view]">) {
  const { view } = await params;
  // "week-mixed" (V1.2 P0-2): one future among the FX trades, so units and steps aren't added.
  if (view === "week-mixed") return <LabLiveTrades view="week" mixed />;
  // S2A edge-state fixtures (losing, breakeven, missing R, 7-day, discretionary, ungraded, large values, mixed currencies).
  if (view === "week-states") return <LabLiveTrades view="week" states />;
  if (view === "week-mixed-currencies") return <LabLiveTrades view="week" states mixedCurrencies />;
  // S2B multi-trade & edge-state Day fixtures.
  if (view === "day-states") return <LabLiveTrades view="day" states />;
  if (view === "day-mixed-currencies") return <LabLiveTrades view="day" states mixedCurrencies />;
  // S2C Table edge-state, pagination (101 rows), mixed-step and mixed-currency fixtures.
  if (view === "table-mixed") return <LabLiveTrades view="table" mixed />;
  if (view === "table-states") return <LabLiveTrades view="table" states />;
  if (view === "table-mixed-currencies") return <LabLiveTrades view="table" states mixedCurrencies />;
  if (view !== "day" && view !== "week" && view !== "table") notFound();
  if (view === "table")
    return (
      <Suspense fallback={<LabLiveTrades view="table" />}>
        <FilteredTable searchParams={searchParams} />
      </Suspense>
    );
  return <LabLiveTrades view={view} />;
}
