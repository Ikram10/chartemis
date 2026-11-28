import type { Metadata } from "next";
import { NotebookBody, NotebookShell } from "../../notebook-page";

export const metadata: Metadata = { title: "Note · Notebook" };

export default function NotebookPage({ params }: PageProps<"/notebook/note/[id]">) {
  return (
    <NotebookShell pathname="/notebook">
      <Body params={params} />
    </NotebookShell>
  );
}

async function Body({ params }: { params: PageProps<"/notebook/note/[id]">["params"] }) {
  const p = await params;
  return <NotebookBody pathname="/notebook" view={{ kind: "note", id: p.id }} />;
}
