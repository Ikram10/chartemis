"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function ReportsError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="reports" title="Your reports didn't load" retry={() => retry()} />;
}
