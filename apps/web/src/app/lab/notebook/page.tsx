import { NotebookPage } from "@/components/notebook/notebook-page";

/** Trade Notes, open on the newest reviewed note (18 Nov). */
export default function LabNotebookPage() {
  return <NotebookPage selection={{ kind: "note", id: "trade-18-nov" }} />;
}
