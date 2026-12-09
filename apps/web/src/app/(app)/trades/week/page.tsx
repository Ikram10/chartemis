import type { Metadata } from "next";
import { PeriodsBody, TradesFrame } from "../periods-page";

export const metadata: Metadata = { title: "Trades · Week" };

/** Trades, Week view (Phase 4B-iii-b-2): week cards on real trades. */
export default function TradesWeekPage({ searchParams }: PageProps<"/trades/week">) {
  return (
    <TradesFrame view="week" searchParams={searchParams} pathname="/trades/week">
      <PeriodsBody view="week" searchParams={searchParams} />
    </TradesFrame>
  );
}
