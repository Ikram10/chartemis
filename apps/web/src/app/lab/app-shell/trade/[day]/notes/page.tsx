import { notFound } from "next/navigation";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { LabLiveTrade } from "../lab-live-trade";

export function generateStaticParams() {
  return [{ day: "16-nov" }];
}

/** The real trade page's Notes tab (4E-i), beside Running P&L, with 16 Nov's sample note. */
export default async function LabAppShellTradeNotes({ params }: PageProps<"/lab/app-shell/trade/[day]/notes">) {
  const trade = labLiveTrade((await params).day);
  if (!trade) notFound();
  return <LabLiveTrade trade={trade} defaultTab="notes" />;
}
