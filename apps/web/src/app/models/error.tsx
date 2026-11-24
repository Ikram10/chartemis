"use client";

import { EmptyState } from "@/components/states";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

/** A failed load shows a plain retry. The error's detail stays on the server. */
export default function ModelsError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <EmptyState
        title="Models didn't load"
        description="Something went wrong loading your models. Try again, or go back to the Dashboard."
        action={
          <div className="flex flex-wrap justify-center gap-3">
            <Button onClick={() => unstable_retry()}>Try again</Button>
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              Back to Dashboard
            </Link>
          </div>
        }
      />
    </main>
  );
}
