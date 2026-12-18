import { History } from "lucide-react";

/** Non-interactive Backtesting scope pill shown in TopBar under Premium (never shows live accounts). */
export function BacktestScopePill({ label = "Backtest · In R" }: { readonly label?: string }) {
  return (
    <span
      data-slot="backtest-scope-pill"
      className="inline-flex h-8 max-w-full items-center gap-1.5 rounded-md border border-hairline bg-raised px-2.5 text-[13px] font-medium text-muted-foreground sm:max-w-[260px]"
    >
      <History aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  );
}
