"use client";

import { PageError } from "@/components/shell/page-problem";

/** A failed read keeps the menu, says which side failed and offers a retry. */
export default function SettingsError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return <PageError active={null} title="Settings didn't load" retry={() => unstable_retry()} />;
}
