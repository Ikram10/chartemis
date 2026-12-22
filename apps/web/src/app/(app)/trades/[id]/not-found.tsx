import type { Route } from "next";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";

/** A trade that isn't yours, was archived, or doesn't exist: one plain message and the way back. */
export default function TradeNotFound() {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <EmptyState
        title="Trade not found"
        description="It may have been archived or removed by an Undo import."
        action={
          <Link href={"/trades" as Route} className={buttonVariants({ variant: "outline" })}>
            All trades
          </Link>
        }
      />
    </main>
  );
}
