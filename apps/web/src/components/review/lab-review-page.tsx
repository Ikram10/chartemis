import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import { labPeriodPack } from "@/lab/review-pack-data";
import type { RepWeekReview } from "@/lib/review/week";
import { addDays } from "@/lib/review/week";
import { WeekReview } from "./week-review";

/** The weekly review lab screen (audit P1-2, Checkpoint A): the lab saves nothing. */
export function LabReviewPage({ review }: { review: RepWeekReview }) {
  const pack = labPeriodPack(review.monday, addDays(review.monday, 4));
  return (
    <AppShell active="review" now={LAB_NOW}>
      {/* The samples describe trades the fixture month doesn't have, so they show no copy button. */}
      <WeekReview review={review} pack={review.sampleNote ? undefined : pack} />
    </AppShell>
  );
}
