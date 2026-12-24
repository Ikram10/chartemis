import type { Route } from "next";
import Link from "@/components/ui/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { AppShell } from "@/components/shell/app-shell";
import { ArrowLeft, History } from "lucide-react";
import { PageTitle } from "@/components/shell/page-title";
import { BacktestScopePill } from "./backtest-scope-pill";

/**
 * The frame of the Backtesting pages (Phase 6B): the app shell, a back link on child pages, the title and "In R" (a
 * backtest balance is notional). The Sessions · Live vs Backtest nav joins in 6C, with Compare. The workbench (a session's
 * page) opens with the sidebar collapsed (design-direction §2.1).
 */
export function BacktestFrame({ title, active, collapsed, variant = "app", base = "/backtest", backLabel = "Backtesting", actions, unit = true, children }: {
  title: string;
  /** The back link's label on child pages: the Backtesting home they return to. */
  backLabel?: string;
  /** "In R · a backtest balance is notional", on pages with figures only. */
  unit?: boolean;
  active: "sessions" | "session";
  collapsed?: boolean;
  variant?: "app" | "lab";
  base?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AppShell
      active="backtest"
      variant={variant}
      collapsed={collapsed}
      headerScope={<BacktestScopePill label={active === "session" ? `Backtest · ${title}` : "Backtest · In R"} />}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            {active === "session" ? (
              <Link href={base as Route} className="type-label inline-flex items-center gap-1.5 self-start rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" /> {backLabel}
              </Link>
            ) : null}
            <PageTitle title={title} icon={<History />} context={unit ? "In R · a backtest balance is notional" : undefined} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions}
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
