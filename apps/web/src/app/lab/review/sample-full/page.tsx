import { LabReviewPage } from "@/components/review/lab-review-page";
import { labSampleFullReview } from "@/lab/review-data";

/** Sample week with all 3 spotlight examples (profitable rule break, disciplined loss, recurring mistake), note excerpts, screenshots, and missed watched rule (#172). */
export default function LabReviewSampleFull() {
  return <LabReviewPage review={labSampleFullReview()} />;
}
