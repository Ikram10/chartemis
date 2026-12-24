import { PageMissing } from "@/components/shell/page-problem";

/** A trade that isn't there (or isn't yours). */
export default function TradeNotFound() {
  return (
    <PageMissing active="trades" title="Trade not found" back={{ href: "/trades", label: "All trades" }}>
      It may have been archived or removed by an Undo import.
    </PageMissing>
  );
}
