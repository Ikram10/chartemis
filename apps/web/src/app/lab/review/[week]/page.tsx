import { notFound } from "next/navigation";
import { LabReviewPage } from "@/components/review/lab-review-page";
import { LAB_REVIEW_WEEKS, labWeekReview } from "@/lab/review-data";

export function generateStaticParams() {
  return LAB_REVIEW_WEEKS.map((week) => ({ week }));
}

export default async function LabReviewWeek({ params }: PageProps<"/lab/review/[week]">) {
  const { week } = await params;
  const review = labWeekReview(week);
  if (!review) notFound();
  return <LabReviewPage review={review} />;
}
