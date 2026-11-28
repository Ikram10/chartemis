import type { Metadata } from "next";
import { TodayRoute } from "../today-page";

export const metadata: Metadata = { title: "Close · Today" };

/** Today, Close: the day's result, mood, sleep, confidence, the note and Close day. */
export default function TodayClose() {
  return <TodayRoute tab="close" />;
}
