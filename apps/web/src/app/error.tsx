"use client";

import { LoadFailed } from "@/components/shell/page-problem";

/** A failure outside the signed-in pages, or in the shell itself. The error's detail stays on the server. */
export default function AppError({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="min-h-screen">
      <LoadFailed title="Chartemis didn't load" retry={() => retry()} />
    </main>
  );
}
