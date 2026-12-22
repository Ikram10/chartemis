"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function PageLoadError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return <PageError active={null} title="This page didn't load" back={{ href: "/", label: "Back to the Dashboard" }} retry={() => unstable_retry()} />;
}
