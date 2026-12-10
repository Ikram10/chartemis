import type { Metadata } from "next";
import { LiveReviewPage } from "./live-review-page";

export const metadata: Metadata = { title: "Weekly review" };

/** The newest week you can review: this week from Friday, last week Monday to Thursday. */
export default function ReviewRoute() {
  return <LiveReviewPage week={Promise.resolve(null)} />;
}
