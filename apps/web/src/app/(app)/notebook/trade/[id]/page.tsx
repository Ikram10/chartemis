import type { Metadata } from "next";
import { NotebookBody, NotebookShell } from "../../notebook-page";

export const metadata: Metadata = { title: "Trade note · Notebook" };

export default function NotebookPage({ params }: PageProps<"/notebook/trade/[id]">) {
  return (
    <NotebookShell pathname="/notebook">
      <Body params={params} />
    </NotebookShell>
  );
}

async function Body({ params }: { params: PageProps<"/notebook/trade/[id]">["params"] }) {
  const p = await params;
  return <NotebookBody pathname="/notebook" view={{ kind: "trade", id: p.id }} />;
}
