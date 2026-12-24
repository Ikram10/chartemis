"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function ReviewError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="review" title="Your weekly review didn't load" back={{ href: "/", label: "Back to the Dashboard" }} retry={() => retry()} />;
}
