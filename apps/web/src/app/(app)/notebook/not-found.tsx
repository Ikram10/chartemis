import { PageMissing } from "@/components/shell/page-problem";

/** A note, folder or day that isn't there (or isn't yours). */
export default function NotebookNotFound() {
  return (
    <PageMissing active="notebook" title="That note isn't here" back={{ href: "/notebook", label: "Back to the Notebook" }}>
      It may have been deleted, or the link is wrong.
    </PageMissing>
  );
}
