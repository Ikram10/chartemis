"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";

/** A failed read shows a plain retry and the way back. The error's detail stays on the server. */
export default function GradeError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <EmptyState
        title="Your trades to grade didn't load"
        description="Check your connection and try again. Drafts you typed are kept in this browser."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => unstable_retry()}>
              Try again
            </Button>
            <Link href={"/trades" as Route} className={buttonVariants({ variant: "ghost" })}>
              Back to Trades
            </Link>
          </div>
        }
      />
    </main>
  );
}
