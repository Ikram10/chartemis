import { notFound } from "next/navigation";
import { LabLiveTrade } from "./lab-live-trade";
import { labLiveTrade } from "@/lab/app-shell-trade";

export function generateStaticParams() {
  return [{ day: "19-nov" }, { day: "12-oct" }, { day: "19-nov-contracts" }];
}

/**
 * The real trade page (4B-iii-b) on fixture trades: 19 Nov (a short with R) and 12 Oct (stop at
 * entry, so no R, and a stored MAE / MFE that breaks Q6). Save keeps MAE and MFE on the page.
 */
export default async function LabAppShellTrade({ params }: PageProps<"/lab/app-shell/trade/[day]">) {
  const trade = labLiveTrade((await params).day);
  if (!trade) notFound();
  return <LabLiveTrade trade={trade} />;
}
