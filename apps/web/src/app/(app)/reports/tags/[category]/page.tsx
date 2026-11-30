import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { loadLibrary } from "@/lib/models/data";
import { reportCategories } from "@/lib/reports/live-categories";
import { LiveReportsPage, ReportsPageSkeleton } from "../../live-reports-page";

const categoriesFor = async (category: string) => {
  const library = await loadLibrary(`/reports/tags/${category}`);
  return reportCategories(library.library, library.entries.map((e) => ({ id: e.model.id, name: e.model.name })));
};

export async function generateMetadata({ params }: PageProps<"/reports/tags/[category]">): Promise<Metadata> {
  const { category } = await params;
  const label = (await categoriesFor(category)).find((c) => c.id === category)?.label;
  return { title: label ? `Tags: ${label} · Reports` : "Reports" };
}

/** One tag report (5C-ii): a category of your library, or Model, Execution window or Session. */
export default function ReportsTagsPage({ params, searchParams }: PageProps<"/reports/tags/[category]">) {
  return (
    <Suspense fallback={<ReportsPageSkeleton tab="tags" />}>
      <TagsPage params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function TagsPage({ params, searchParams }: PageProps<"/reports/tags/[category]">) {
  const { category } = await params;
  if (!(await categoriesFor(category)).some((c) => c.id === category)) notFound();
  return <LiveReportsPage tab="tags" category={category} searchParams={searchParams} />;
}
