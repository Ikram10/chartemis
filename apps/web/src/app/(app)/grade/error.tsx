"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function GradeError({ retry }: { error: Error; retry: () => void }) {
  return <PageError active="grade" title="Your trades to grade didn't load" note="Drafts you typed are kept in this browser." back={{ href: "/trades", label: "Back to Trades" }} retry={() => retry()} />;
}
