import { Suspense } from "react";
import { TradesPage } from "@/components/trades/trades-page";

/** Reads `?columns=open` (the column chooser) at request time. */
async function WithQuery({ searchParams }: { searchParams: PageProps<"/lab/trades/table">["searchParams"] }) {
  const { columns } = await searchParams;
  return <TradesPage view="table" columnsOpen={columns === "open"} />;
}

export default function LabTradesTablePage({ searchParams }: PageProps<"/lab/trades/table">) {
  return (
    <Suspense fallback={<TradesPage view="table" />}>
      <WithQuery searchParams={searchParams} />
    </Suspense>
  );
}
