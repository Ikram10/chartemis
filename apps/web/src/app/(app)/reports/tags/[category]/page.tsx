import type { Metadata, Route } from "next";
import { notFound, redirect, unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { carriedQuery } from "@/lib/analytics/filter-params";
import { loadLibrary } from "@/lib/models/data";
import { FIELD_REPORTS, reportCategories } from "@/lib/reports/live-categories";
import { LiveReportsPage, ReportsPageSkeleton } from "../../live-reports-page";

/** The menu's categories; null when the library couldn't be read (the page then says so in its body, never 404s). */
const categoriesFor = async (category: string) => {
  try {
    const library = await loadLibrary(`/reports/tags/${category}`);
    return reportCategories(library.library);
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
};

export async function generateMetadata({ params }: PageProps<"/reports/tags/[category]">): Promise<Metadata> {
  const { category } = await params;
  const label = (await categoriesFor(category))?.find((c) => c.id === category)?.label;
  return { title: label ? `Tags: ${label} · Reports` : "Reports" };
}

/** One tag report (5C-ii): a category of your library. Model, Execution window and Session have their own reports. */
export default function ReportsTagsPage({ params, searchParams }: PageProps<"/reports/tags/[category]">) {
  return (
    <Suspense fallback={<ReportsPageSkeleton tab="tags" />}>
      <TagsPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TagsPage({ params, searchParams }: PageProps<"/reports/tags/[category]">) {
  const { category } = await params;
  if (Object.hasOwn(FIELD_REPORTS, category)) {
    const q = carriedQuery(await searchParams);
    redirect(`/reports/${FIELD_REPORTS[category]}${q ? `?${q}` : ""}` as Route);
  }
  const categories = await categoriesFor(category);
  if (categories && !categories.some((c) => c.id === category)) notFound();
  return <LiveReportsPage tab="tags" category={category} searchParams={searchParams} />;
}
