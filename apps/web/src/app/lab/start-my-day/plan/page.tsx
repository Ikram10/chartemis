import { Suspense } from "react";
import { StartMyDayPage } from "@/components/start-my-day/start-my-day-page";

/** Reads `?templates=open` (the template picker) and `?import=pending` (the Import banner) at request time. */
async function WithQuery({ searchParams }: { searchParams: PageProps<"/lab/start-my-day/plan">["searchParams"] }) {
  const { templates, import: importState } = await searchParams;
  return <StartMyDayPage tab="plan" templatesOpen={templates === "open"} importPending={importState === "pending"} />;
}

export default function LabStartMyDayPlanPage({ searchParams }: PageProps<"/lab/start-my-day/plan">) {
  return (
    <Suspense fallback={<StartMyDayPage tab="plan" />}>
      <WithQuery searchParams={searchParams} />
    </Suspense>
  );
}
