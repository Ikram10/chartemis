"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";

/** A failed read shows a plain retry and the way back. The error's detail stays on the server. */
export default function ReviewError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <EmptyState
        title="Your weekly review didn't load"
        description="Check your connection and try again."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => unstable_retry()}>
              Try again
            </Button>
            <Link href={"/" as Route} className={buttonVariants({ variant: "ghost" })}>
              Back to the Dashboard
            </Link>
          </div>
        }
      />
    </main>
  );
}
