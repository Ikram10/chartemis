import { PageMissing } from "@/components/shell/page-problem";

/** A session that isn't yours or doesn't exist (an archived one can't be edited): the way back. */
export default function SessionNotFound() {
  return (
    <PageMissing active="backtest" title="Session not found" back={{ href: "/backtest", label: "All sessions" }}>
      It may not exist, or it is archived and can&apos;t be edited until it is restored.
    </PageMissing>
  );
}
