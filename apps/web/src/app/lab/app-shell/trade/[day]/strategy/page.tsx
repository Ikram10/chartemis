import { notFound } from "next/navigation";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { LabLiveTrade } from "../lab-live-trade";

export function generateStaticParams() {
  return [{ day: "16-nov" }, { day: "12-nov" }, { day: "13-nov" }, { day: "19-nov" }];
}

/**
 * The real trade page's Strategy tab (4C-ii) on fixture grades: 16 Nov (a missed hard rule, rule
 * break), 12 Nov (A+), 13 Nov (new closes joined since it was graded, Q134) and 19 Nov (not graded yet).
 */
export default async function LabAppShellTradeStrategy({ params }: PageProps<"/lab/app-shell/trade/[day]/strategy">) {
  const trade = labLiveTrade((await params).day);
  if (!trade) notFound();
  return <LabLiveTrade trade={trade} defaultTab="strategy" />;
}
