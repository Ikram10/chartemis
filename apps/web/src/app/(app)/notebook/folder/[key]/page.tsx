import type { Metadata } from "next";
import { NotebookBody, NotebookShell } from "../../notebook-page";

export const metadata: Metadata = { title: "Notebook" };

export default function NotebookPage({ params }: PageProps<"/notebook/folder/[key]">) {
  return (
    <NotebookShell pathname="/notebook">
      <Body params={params} />
    </NotebookShell>
  );
}

async function Body({ params }: { params: PageProps<"/notebook/folder/[key]">["params"] }) {
  const p = await params;
  return <NotebookBody pathname="/notebook" view={{ kind: "folder", key: p.key }} />;
}
