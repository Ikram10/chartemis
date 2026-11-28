import type { Metadata } from "next";
import { NotebookBody, NotebookShell } from "../../notebook-page";

export const metadata: Metadata = { title: "Sessions Recap · Notebook" };

export default function NotebookPage({ params }: PageProps<"/notebook/recap/[day]">) {
  return (
    <NotebookShell pathname="/notebook">
      <Body params={params} />
    </NotebookShell>
  );
}

async function Body({ params }: { params: PageProps<"/notebook/recap/[day]">["params"] }) {
  const p = await params;
  return <NotebookBody pathname="/notebook" view={{ kind: "recap", day: p.day }} />;
}
