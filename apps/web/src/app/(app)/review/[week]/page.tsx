import type { Metadata } from "next";
import { LiveReviewPage } from "../live-review-page";

export const metadata: Metadata = { title: "Weekly review" };

/** One week's review (a Monday, e.g. /review/2026-11-09). */
export default function ReviewWeekRoute({ params }: PageProps<"/review/[week]">) {
  return <LiveReviewPage week={params.then((p) => p.week)} />;
}
