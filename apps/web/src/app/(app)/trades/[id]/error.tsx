"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function TradeError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="trades" title="This trade didn't load" back={{ href: "/trades", label: "All trades" }} retry={() => retry()} />;
}
