"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function ProgressError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="progress" title="Your progress didn't load" back={{ href: "/", label: "Back to the Dashboard" }} retry={() => retry()} />;
}
