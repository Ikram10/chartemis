import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { Notebook, NotebookHeader, type NotebookSelection } from "./notebook";

/** Notebook lab screen (design-direction §2.7): folders · note list · editor. */
export function NotebookPage({ selection }: { selection: NotebookSelection }) {
  return (
    <AppShell active="notebook" now={LAB_NOW}>
      <div className="flex flex-col gap-6">
        <NotebookHeader />
        <Notebook selection={selection} />
      </div>
    </AppShell>
  );
}
