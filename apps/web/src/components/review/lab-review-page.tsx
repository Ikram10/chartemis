import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { AppShell } from "@/components/shell/app-shell";
import type { RepWeekReview } from "@/lib/review/week";
import { WeekReview } from "./week-review";

/** The weekly review lab screen (audit P1-2, Checkpoint A): the lab saves nothing. */
export function LabReviewPage({ review }: { review: RepWeekReview }) {
  return (
    <AppShell active="review" now={LAB_NOW}>
      <WeekReview review={review} />
    </AppShell>
  );
}
