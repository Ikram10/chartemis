"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function NotebookError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="notebook" title="Your Notebook didn't load" retry={() => retry()} />;
}
