import type { Route } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { carriedQuery, type ParamsInput } from "@/lib/analytics/filter-params";
import { LAB_LIVE_CATEGORIES } from "@/lab/reports-figures";

export default function LabLiveReportsTagsIndex({ searchParams }: { searchParams: Promise<ParamsInput> }) {
  return (
    <Suspense fallback={null}>
      <ToFirst searchParams={searchParams} />
    </Suspense>
  );
}

async function ToFirst({ searchParams }: { searchParams: Promise<ParamsInput> }): Promise<never> {
  const q = carriedQuery(await searchParams, { rulesMissed: true });
  redirect(`/lab/app-shell/reports/tags/${LAB_LIVE_CATEGORIES[0]?.id ?? "model"}${q ? `?${q}` : ""}` as Route);
}
