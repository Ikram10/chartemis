import type { Route } from "next";
import type { ReactNode } from "react";
import { mixedReason } from "@/lib/accounts/selection";
import type { Currency } from "@/lib/accounts/model";
import Link from "next/link";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";

/** The signed-in Dashboard until trades exist: one plain next step. No slogan on an empty state (Q20, Q92). */
export function HomeNextStep({ activeAccounts, totalAccounts, accountsPath = "/settings/accounts" }: { activeAccounts: number; totalAccounts: number; accountsPath?: string }) {
  if (totalAccounts === 0) {
    return (
      <EmptyState
        title="Add your first account"
        description="Set its balance and your firm's limits. Your figures will start here."
        action={
          <Link href={`${accountsPath}/add` as Route} className={buttonVariants()}>
            Add account
          </Link>
        }
      />
    );
  }
  if (activeAccounts === 0) {
    return (
      <EmptyState
        title="No active accounts"
        description="Your accounts are archived. Restore one, or add a new one."
        action={
          <Link href={accountsPath as Route} className={buttonVariants({ variant: "outline" })}>
            View accounts
          </Link>
        }
      />
    );
  }
  return (
    <EmptyState
      title="No trades yet"
      description={`${activeAccounts === 1 ? "Your account is" : `Your ${activeAccounts} active accounts are`} ready. Trades will appear here once journaling opens.`}
      action={
        <Link href={accountsPath as Route} className={buttonVariants({ variant: "outline" })}>
          View accounts
        </Link>
      }
    />
  );
}

/** The Dashboard's heading on the signed-in app. */
export function HomeHeader({ controls, mixed = false, currencies = [] }: { controls?: ReactNode; mixed?: boolean; currencies?: readonly Currency[] }) {
  return (
    <header className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="type-label text-muted-foreground">Tracking</p>
          <h1 className="type-page-title">Dashboard</h1>
        </div>
        {controls ? <div className="flex flex-wrap items-center gap-2">{controls}</div> : null}
      </div>
      {mixed ? <p className="type-label text-muted-foreground">Money view is off: {mixedReason(currencies)}. Money is shown per account and never added together; R and pips still work.</p> : null}
    </header>
  );
}
