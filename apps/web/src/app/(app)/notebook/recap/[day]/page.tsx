import type { Route } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

/** A day's recap is part of its Daily entry (Ikram, 25 Dec 2026); links saved before then still lead to it. */
export default function Page({ params }: PageProps<"/notebook/recap/[day]">) {
  return (
    <Suspense fallback={null}>
      <ToDay params={params} />
    </Suspense>
  );
}

async function ToDay({ params }: { params: Promise<{ day: string }> }): Promise<never> {
  redirect(`/notebook/day/${encodeURIComponent((await params).day)}` as Route);
}
