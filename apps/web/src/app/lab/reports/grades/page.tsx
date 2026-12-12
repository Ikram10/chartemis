import { Suspense } from "react";
import { ReportsPage } from "@/lab/reports-page";

async function WithQuery({ searchParams }: { searchParams: PageProps<"/lab/reports/grades">["searchParams"] }) {
  const { bias } = await searchParams;
  return <ReportsPage tab="grades" biasSample={bias === "sample"} />;
}

export default function LabReportsGradesPage({ searchParams }: PageProps<"/lab/reports/grades">) {
  return (
    <Suspense fallback={<ReportsPage tab="grades" />}>
      <WithQuery searchParams={searchParams} />
    </Suspense>
  );
}
