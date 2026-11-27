import { notFound } from "next/navigation";
import { TradePage } from "@/components/trade/trade-page";
import { tradePage } from "@/lab/trade-page-data";

export function generateStaticParams() {
  return [{ day: "19-nov" }];
}

/**
 * A typed MAE / MFE that breaks Q6 (4B-iii-b, Checkpoint A): on the 19 Nov short the MFE 1.08300
 * is above the exit 1.08225, and the MAE 1.08400 is below the entry 1.08425. Save stays off and
 * each problem names the fill it is measured against (Q128, Q129).
 */
export default async function LabTradeExcursionFlag({ params }: PageProps<"/lab/trade/[day]/excursion/flag">) {
  const trade = tradePage((await params).day);
  if (!trade) notFound();
  return <TradePage trade={trade} excursion={{ initialDraft: { mae: "1.08400", mfe: "1.08300" } }} />;
}
