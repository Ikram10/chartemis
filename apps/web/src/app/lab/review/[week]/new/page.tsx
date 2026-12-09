import { notFound } from "next/navigation";
import { LabReviewPage } from "@/components/review/lab-review-page";
import { LAB_REVIEW_WEEKS, labWeekReview } from "@/lab/review-data";

/** A lab week before it is reviewed: the form, with the suggested rule picked. */
export function generateStaticParams() {
  return LAB_REVIEW_WEEKS.map((week) => ({ week }));
}

export default async function LabReviewWeekNew({ params }: PageProps<"/lab/review/[week]/new">) {
  const { week } = await params;
  const review = labWeekReview(week, true);
  if (!review) notFound();
  return <LabReviewPage review={review} />;
}
