import type { Route } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { carriedQuery, type ParamsInput } from "@/lib/analytics/filter-params";
import { loadLibrary } from "@/lib/models/data";
import { reportCategories } from "@/lib/reports/live-categories";

/** `/reports/tags` redirects to the first tag category while keeping the URL's filters and date range (P1-6 / D5). */
export default function ReportsTagsIndex({ searchParams }: { searchParams: Promise<ParamsInput> }) {
  return (
    <Suspense fallback={null}>
      <ToFirstCategory searchParams={searchParams} />
    </Suspense>
  );
}

async function ToFirstCategory({ searchParams }: { searchParams: Promise<ParamsInput> }): Promise<never> {
  const q = carriedQuery(await searchParams);
  let first = "model";
  try {
    const library = await loadLibrary("/reports/tags");
    const cats = reportCategories(
      library.library,
      library.entries.map((e) => ({ id: e.model.id, name: e.model.name })),
    );
    if (cats[0]?.id) first = cats[0].id;
  } catch {
    // Fall back to the built-in Model category.
  }
  redirect(`/reports/tags/${first}${q ? `?${q}` : ""}` as Route);
}
