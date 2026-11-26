"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import { NextModelPage } from "./model-page";
import { isNextModelTab } from "./tabs";

/** A model's page under its layout: the tab comes from the URL, so switching tabs keeps the header and the editor's state. */
export function AppModelPage({ slug }: { slug: string }) {
  const segment = useSelectedLayoutSegment();
  return <NextModelPage slug={slug} tab={segment && isNextModelTab(segment) ? segment : "overview"} />;
}
