"use client";

import { useSearchParams } from "next/navigation";

/**
 * "Version N published" after the editor's publish (it opens the page with `?published=1`). Read in
 * the browser, so the server-rendered page never depends on the query.
 */
export function PublishedNotice({ number }: { number: number }) {
  const published = useSearchParams().get("published") === "1";
  if (!published) return null;
  return (
    <p role="status" className="type-body rounded-md bg-raised px-4 py-3">
      Version {number} published and locked. Copy the changes for the docs and the claude.ai Trading project below.
    </p>
  );
}
