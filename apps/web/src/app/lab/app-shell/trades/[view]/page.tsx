import { notFound } from "next/navigation";
import { LabLiveTrades } from "./lab-live-trades";

export function generateStaticParams() {
  return [{ view: "day" }, { view: "week" }, { view: "table" }];
}

/** The real Day, Week and Table views (4B-iii-b-2; the table since V1.1 P1-12, F13) on the fixture month, through the same builder as the app. */
export default async function LabAppShellTrades({ params }: PageProps<"/lab/app-shell/trades/[view]">) {
  const { view } = await params;
  if (view !== "day" && view !== "week" && view !== "table") notFound();
  return <LabLiveTrades view={view} />;
}
