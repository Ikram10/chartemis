import { Suspense } from "react";
import { StartMyDayPage } from "@/components/start-my-day/start-my-day-page";

/** Reads `?templates=open` (the template picker) at request time. */
async function WithQuery({ searchParams }: { searchParams: PageProps<"/lab/start-my-day/plan">["searchParams"] }) {
  const { templates } = await searchParams;
  return <StartMyDayPage tab="plan" templatesOpen={templates === "open"} />;
}

export default function LabStartMyDayPlanPage({ searchParams }: PageProps<"/lab/start-my-day/plan">) {
  return (
    <Suspense fallback={<StartMyDayPage tab="plan" />}>
      <WithQuery searchParams={searchParams} />
    </Suspense>
  );
}
