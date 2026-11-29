import { notFound } from "next/navigation";
import { labLiveTrade } from "@/lab/app-shell-trade";
import { LabLiveTrade } from "../lab-live-trade";

export function generateStaticParams() {
  return [{ day: "16-nov" }];
}

/** The real trade page's Attachments tab (4E-ii): 16 Nov's two sample screenshots; nothing is uploaded in the lab. */
export default async function LabAppShellTradeAttachments({ params }: PageProps<"/lab/app-shell/trade/[day]/attachments">) {
  const trade = labLiveTrade((await params).day);
  if (!trade) notFound();
  return <LabLiveTrade trade={trade} defaultTab="attachments" />;
}
