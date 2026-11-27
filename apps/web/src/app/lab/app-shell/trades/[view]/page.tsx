import { notFound } from "next/navigation";
import { LabLiveTrades } from "./lab-live-trades";

export function generateStaticParams() {
  return [{ view: "day" }, { view: "week" }];
}

/** The real Day and Week views (4B-iii-b-2) on the fixture month, through the same builder as the app. */
export default async function LabAppShellTrades({ params }: PageProps<"/lab/app-shell/trades/[view]">) {
  const { view } = await params;
  if (view !== "day" && view !== "week") notFound();
  return <LabLiveTrades view={view} />;
}
