import type { Metadata } from "next";
import { TodayRoute } from "./today-page";

export const metadata: Metadata = { title: "Today" };

/** Today, Prepare: the plan beside the Today card. */
export default function TodayPrepare() {
  return <TodayRoute tab="prepare" />;
}
