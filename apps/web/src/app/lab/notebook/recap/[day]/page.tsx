import { notFound } from "next/navigation";
import { NotebookPage } from "@/components/notebook/notebook-page";
import { notesIn } from "@/lab/notebook-data";

const param = (date: string) => `${Number(date.slice(8, 10))}-nov`;

export function generateStaticParams() {
  return notesIn("sessions-recap").map((n) => ({ day: param(n.date) }));
}

export default async function LabNotebookRecapPage({ params }: PageProps<"/lab/notebook/recap/[day]">) {
  const { day } = await params;
  const note = notesIn("sessions-recap").find((n) => param(n.date) === day);
  if (!note) notFound();
  return <NotebookPage selection={{ kind: "note", id: note.id }} />;
}
