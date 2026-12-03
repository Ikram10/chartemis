import type { ReactNode } from "react";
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
