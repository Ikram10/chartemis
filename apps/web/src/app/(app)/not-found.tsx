import { PageMissing } from "@/components/shell/page-problem";

/** A record that isn't yours or doesn't exist, on a page with no words of its own. */
export default function PageNotFound() {
  return (
    <PageMissing active={null} title="Page not found" back={{ href: "/", label: "Back to the Dashboard" }}>
      It may have been removed, or the link is wrong.
    </PageMissing>
  );
}
