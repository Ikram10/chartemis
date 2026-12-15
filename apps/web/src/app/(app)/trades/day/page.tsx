import type { Metadata } from "next";
import { PeriodsBody, TradesFrame } from "../periods-page";

export const metadata: Metadata = { title: "Trades · Day" };

/** Trades, Day view (Phase 4B-iii-b-2): day cards on real trades. */
export default function TradesDayPage({ searchParams }: PageProps<"/trades/day">) {
  return (
    <TradesFrame view="day" pathname="/trades/day" searchParams={searchParams}>
      <PeriodsBody view="day" searchParams={searchParams} />
    </TradesFrame>
  );
}
