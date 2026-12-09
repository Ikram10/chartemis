import { LabReviewPage } from "@/components/review/lab-review-page";
import { LAB_REVIEW_LATEST, labWeekReview } from "@/lab/review-data";

/** The newest week to review at the lab's now (Thu 19 Nov 2026): 9–13 Nov. */
export default function LabReview() {
  return <LabReviewPage review={labWeekReview(LAB_REVIEW_LATEST)!} />;
}
