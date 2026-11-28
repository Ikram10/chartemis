import type { Metadata } from "next";
import { NotebookBody, NotebookShell } from "../../notebook-page";

export const metadata: Metadata = { title: "Daily Journal · Notebook" };

export default function NotebookPage({ params }: PageProps<"/notebook/day/[day]">) {
  return (
    <NotebookShell pathname="/notebook">
      <Body params={params} />
    </NotebookShell>
  );
}

async function Body({ params }: { params: PageProps<"/notebook/day/[day]">["params"] }) {
  const p = await params;
  return <NotebookBody pathname="/notebook" view={{ kind: "day", day: p.day }} />;
}
