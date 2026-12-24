"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function TodayError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="today" title="Your day didn't load" back={{ href: "/", label: "Back to the Dashboard" }} retry={() => retry()} />;
}
