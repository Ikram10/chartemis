import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { AppShell } from "@/components/shell/app-shell";
import { BacktestNav } from "./backtest-lab";

/**
 * The frame of the Backtesting pages (Phase 6B): the app shell, the title, "In R" (a backtest balance
 * is notional) and the Sessions link. Live vs Backtest joins the nav in 6C. The workbench (a session's
 * page) opens with the sidebar collapsed (design-direction §2.1).
 */
export function BacktestFrame({ title, active, collapsed, variant = "app", base = "/backtest", actions, children }: {
  title: string;
  active: "sessions" | "session";
  collapsed?: boolean;
  variant?: "app" | "lab";
  base?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AppShell active="backtest" variant={variant} collapsed={collapsed}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h1 className="type-page-title">{title}</h1>
            <p className="type-label text-muted-foreground">In R · a backtest balance is notional</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
            <BacktestNav active={active} base={base} compare={false} />
          </div>
        </div>
        {children}
      </div>
    </AppShell>
  );
}

/** Before a backtest account, or before the first session: one next step. */
export function BacktestStart({ kind, newHref }: { kind: "account" | "session"; newHref?: string | null }) {
  return kind === "account" ? (
    <EmptyState
      title="Add a backtest account first"
      description="Backtest trades live on their own account, so they never mix with your live figures."
      action={
        <Link href={"/settings/accounts/add" as Route} className={buttonVariants()}>
          Add a backtest account
        </Link>
      }
    />
  ) : (
    <EmptyState
      title="Start your first session"
      description="A session is one model replayed over a market range on a backtest account. Its trades are sized and graded as you go."
      action={
        newHref ? (
          <Link href={newHref as Route} className={buttonVariants()}>
            New session
          </Link>
        ) : (
          <Link href={"/settings/accounts" as Route} className={buttonVariants({ variant: "outline" })}>
            Restore a backtest account
          </Link>
        )
      }
    />
  );
}
