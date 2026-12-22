"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function TradeError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return <PageError active="trades" title="This trade didn't load" back={{ href: "/trades", label: "All trades" }} retry={() => unstable_retry()} />;
}
