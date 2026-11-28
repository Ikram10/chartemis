import { notFound } from "next/navigation";
import { LAB_NOTEBOOK_VIEWS, type LabNotebookView } from "@/lab/app-shell-notebook";
import { LabNotebook } from "./lab-notebook";

export function generateStaticParams() {
  return LAB_NOTEBOOK_VIEWS.map((view) => ({ view }));
}

/** The live Notebook (4E-i) on the fixture month: the app's components with sample notes; nothing is saved. */
export default async function LabAppShellNotebook({ params }: PageProps<"/lab/app-shell/notebook/[view]">) {
  const { view } = await params;
  if (!(LAB_NOTEBOOK_VIEWS as readonly string[]).includes(view)) notFound();
  return <LabNotebook view={view as LabNotebookView} />;
}
