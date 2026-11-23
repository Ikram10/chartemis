import { NotebookPage } from "@/components/notebook/notebook-page";

export default function LabNotebookMyNotesPage() {
  return <NotebookPage selection={{ kind: "folder", id: "my-notes" }} />;
}
