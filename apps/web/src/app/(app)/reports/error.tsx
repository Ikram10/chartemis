"use client";

import { EmptyState } from "@/components/states";
import { Button } from "@/components/ui/button";

/** A failed Reports page shows a plain retry. The error's detail stays on the server. */
export default function ReportsError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <EmptyState
        title="Your reports didn't load"
        description="Check your connection and try again."
        action={
          <Button variant="outline" onClick={() => unstable_retry()}>
            Try again
          </Button>
        }
      />
    </main>
  );
}
