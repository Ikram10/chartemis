"use client";

import { LoadFailed } from "@/components/shell/page-problem";

/** A failure outside the signed-in pages, or in the shell itself. The error's detail stays on the server. */
export default function AppError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <main className="min-h-screen">
      <LoadFailed title="Chartemis didn't load" retry={() => unstable_retry()} />
    </main>
  );
}
