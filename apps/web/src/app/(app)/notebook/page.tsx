import type { Metadata } from "next";
import { NotebookBody, NotebookShell } from "./notebook-page";

/** The Notebook (4E-i): All notes, no note open. */
export const metadata: Metadata = { title: "Notebook" };

export default function NotebookPage() {
  return (
    <NotebookShell pathname="/notebook">
      <NotebookBody pathname="/notebook" view={{ kind: "folder", key: "all" }} />
    </NotebookShell>
  );
}
