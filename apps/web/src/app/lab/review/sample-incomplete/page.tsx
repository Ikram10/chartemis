import { LabReviewPage } from "@/components/review/lab-review-page";
import { labSampleIncompleteReview } from "@/lab/review-data";

/** Sample incomplete-grades week (2 of 4 trades not graded yet, Passed model 4/5 disciplined loss, and 4-week fallback recurring mistake; #172). */
export default function LabReviewSampleIncomplete() {
  return <LabReviewPage review={labSampleIncompleteReview()} />;
}
