import { notFound } from "next/navigation";
import { NotebookPage } from "@/components/notebook/notebook-page";
import { NOTES } from "@/lab/notebook-data";
import { TRADE_PAGES } from "@/lab/trade-page-data";

export function generateStaticParams() {
  return TRADE_PAGES.map((t) => ({ day: t.slug }));
}

export default async function LabNotebookTradePage({ params }: PageProps<"/lab/notebook/trade/[day]">) {
  const { day } = await params;
  if (!TRADE_PAGES.some((t) => t.slug === day)) notFound();
  const note = NOTES.find((n) => n.tradeId === day)!;
  return <NotebookPage selection={{ kind: "note", id: note.id }} />;
}
