import { notFound } from "next/navigation";
import { NotebookPage } from "@/components/notebook/notebook-page";
import { NOTES } from "@/lab/notebook-data";

/** The template picker, open on a trade note that is still empty. */
const emptyTradeNotes = () => NOTES.filter((n) => n.tradeId && n.body.kind === "empty");

export function generateStaticParams() {
  return emptyTradeNotes().map((n) => ({ day: n.tradeId! }));
}

export default async function LabNotebookTemplatesPage({ params }: PageProps<"/lab/notebook/trade/[day]/templates">) {
  const { day } = await params;
  const note = emptyTradeNotes().find((n) => n.tradeId === day);
  if (!note) notFound();
  return <NotebookPage selection={{ kind: "note", id: note.id, templates: true }} />;
}
