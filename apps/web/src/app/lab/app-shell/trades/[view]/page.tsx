import { notFound } from "next/navigation";
import { LabLiveTrades } from "./lab-live-trades";

export function generateStaticParams() {
  return [{ view: "day" }, { view: "week" }, { view: "table" }, { view: "week-mixed" }];
}

/** The real Day, Week and Table views (4B-iii-b-2; the table since V1.1 P1-12, F13) on the fixture month, through the same builder as the app. */
export default async function LabAppShellTrades({ params }: PageProps<"/lab/app-shell/trades/[view]">) {
  const { view } = await params;
  // "week-mixed" (V1.2 P0-2): one future among the FX trades, so units and steps aren't added.
  if (view === "week-mixed") return <LabLiveTrades view="week" mixed />;
  if (view !== "day" && view !== "week" && view !== "table") notFound();
  return <LabLiveTrades view={view} />;
}
