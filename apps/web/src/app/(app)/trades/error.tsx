"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function TradesError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="trades" title="Your trades didn't load" retry={() => retry()} />;
}
