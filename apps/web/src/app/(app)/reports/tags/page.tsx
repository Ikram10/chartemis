import type { Route } from "next";
import { redirect, unstable_rethrow } from "next/navigation";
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
  let first: string | undefined;
  try {
    const library = await loadLibrary("/reports/tags");
    const cats = reportCategories(library.library);
    first = cats[0]?.id;
  } catch (e) {
    unstable_rethrow(e);
    // Models and rules needs no tag category, and says so itself if your library can't be read.
  }
  redirect(`/reports/${first ? `tags/${first}` : "models"}${q ? `?${q}` : ""}` as Route);
}
