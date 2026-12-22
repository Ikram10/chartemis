"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/states";
import { Button, buttonVariants } from "@/components/ui/button";

/** A failed load shows a plain retry and a way back. The error's detail stays on the server. */
export default function TradeError({ unstable_retry }: { error: Error; unstable_retry: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <EmptyState
        title="This trade didn't load"
        description="Check your connection and try again."
        action={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => unstable_retry()}>
              Try again
            </Button>
            <Link href={"/trades" as Route} className={buttonVariants({ variant: "ghost" })}>
              All trades
            </Link>
          </div>
        }
      />
    </main>
  );
}
