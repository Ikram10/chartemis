import { notFound } from "next/navigation";
import { TradePage } from "@/components/trade/trade-page";
import { tradePage } from "@/lab/trade-page-data";

export function generateStaticParams() {
  return [{ day: "19-nov" }];
}

/**
 * The MAE / MFE entry (4B-iii-b, Checkpoint A): 19 Nov, a short from 1.08425 closed at 1.08225,
 * with the form open and two prices that pass Q6 on every fill. Save keeps them on the page.
 */
export default async function LabTradeExcursion({ params }: PageProps<"/lab/trade/[day]/excursion">) {
  const trade = tradePage((await params).day);
  if (!trade) notFound();
  return <TradePage trade={trade} excursion={{ initialDraft: { mae: "1.08460", mfe: "1.08190" } }} />;
}
