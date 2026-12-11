"use client";

import { ArrowUpRight, CalendarCheck, CalendarDays, ChartColumn, ChartLine, CircleHelp, ClipboardCheck, History, LayoutDashboard, NotebookPen, Plus, Settings, Sun, Target, Wallet, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { ShellVariant } from "./app-shell";

export type NavId = "dashboard" | "today" | "trades" | "grade" | "notebook" | "reports" | "strategies" | "backtest" | "accounts" | "progress" | "review" | "help";

interface NavItem {
  readonly id: NavId;
  readonly label: string;
  readonly icon: LucideIcon;
  /** Lab route, once that screen exists. */
  readonly href?: Route;
  /** Opens inside the Settings frame (switches sidebar context). */
  readonly settingsCue?: boolean;
}

/**
 * design-direction §2.1 + Decision D1 (P1-2): Today sits at the top of the main sidebar beside
 * Dashboard so Prepare → Grade → Close is 1 click from every screen. Settings stays in the avatar
 * menu, and Trading accounts carries a clear Settings cue because it enters the Settings frame.
 */
const MAIN: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/lab/dashboard" },
  { id: "today", label: "Today", icon: Sun, href: "/lab/app-shell/day" as Route },
  { id: "trades", label: "Trades", icon: CalendarDays, href: "/lab/trades/day" },
  { id: "grade", label: "Grade", icon: ClipboardCheck, href: "/lab/grade" },
  { id: "notebook", label: "Notebook", icon: NotebookPen, href: "/lab/notebook" },
  { id: "reports", label: "Reports", icon: ChartColumn, href: "/lab/reports/performance" },
  { id: "strategies", label: "Models", icon: Target, href: "/lab/models" },
  { id: "accounts", label: "Trading accounts", icon: Wallet, href: "/lab/settings/accounts", settingsCue: true },
];
/**
 * Real screens built so far. The app's sidebar lists only these (3R-iv, ux-review U1: unbuilt items
 * are hidden until they work); the lab still shows every screen.
 */
const APP_HREFS: Partial<Record<NavId, Route>> = {
  dashboard: "/",
  today: "/today" as Route,
  trades: "/trades" as Route,
  grade: "/grade" as Route,
  notebook: "/notebook" as Route,
  reports: "/reports/performance" as Route,
  strategies: "/models",
  accounts: "/settings/accounts",
  progress: "/progress" as Route,
  review: "/review" as Route,
  backtest: "/backtest" as Route,
};

const SECONDARY: readonly NavItem[] = [
  { id: "progress", label: "Progress Tracker", icon: ChartLine, href: "/lab/progress" },
  { id: "review", label: "Weekly review", icon: CalendarCheck, href: "/lab/review" as Route },
  { id: "backtest", label: "Backtesting", icon: History, href: "/lab/backtest" as Route },
];

function NavLink({ item, active, collapsed, variant }: { item: NavItem; active: boolean; collapsed: boolean; variant: ShellVariant }) {
  const Icon = item.icon;
  const href = variant === "app" ? APP_HREFS[item.id] : item.href;
  const classes = cn(
    "type-body flex h-9 items-center gap-3 rounded-md px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    collapsed && "w-9 justify-center px-0",
    active ? "bg-raised font-medium text-primary shadow-[inset_2px_0_0_0_var(--ct-brass)]" : href ? "text-muted-foreground hover:bg-raised hover:text-foreground" : "cursor-default text-muted-foreground",
  );
  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.5} className={cn("size-[18px] shrink-0", !href && collapsed && "opacity-60")} />
      <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
      {!href && !collapsed ? <span className="type-micro ml-auto shrink-0 text-muted-foreground">Soon</span> : null}
      {href && item.settingsCue && !collapsed ? (
        <span aria-hidden title="Opens in Settings" className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-muted-foreground">
          <Settings strokeWidth={1.5} className="size-3.5" />
          <ArrowUpRight strokeWidth={1.5} className="size-3" />
        </span>
      ) : null}
    </>
  );
  // Screens not yet built in the lab are shown, but cannot be followed.
  const element = href ? (
    <Link href={href} aria-current={active ? "page" : undefined} className={classes}>
      {body}
    </Link>
  ) : (
    <span role="link" aria-disabled="true" tabIndex={collapsed ? 0 : -1} className={classes}>
      {body}
    </span>
  );
  if (!collapsed) return element;
  return (
    <Tooltip>
      <TooltipTrigger render={element} />
      <TooltipContent side="right">{href ? (item.settingsCue ? `${item.label} · Settings` : item.label) : `${item.label} (coming soon)`}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ active, collapsed, variant = "lab" }: { active: NavId | null; collapsed: boolean; variant?: ShellVariant }) {
  const shown = (items: readonly NavItem[]) => (variant === "app" ? items.filter((i) => APP_HREFS[i.id]) : items);
  const secondary = shown(SECONDARY);
  const addHref = (variant === "app" ? "/add-trade" : "/lab/add-trade") as Route;
  return (
    <nav
      aria-label="Main"
      className={cn(
        "flex shrink-0 flex-col gap-1 bg-surface px-3 py-4 transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-[60px] items-center px-2" : "w-60",
      )}
    >
      {/* Add trade: the lab's form, or the app's from Phase 4B. Subtle, not primary: each page keeps its
          own action as the one solid button (V1.1 P0-3). A hairline row aligned with the nav (Ikram, 9 Dec 2026), so it
          never reads as the active nav row or outweighs the page. */}
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger render={<Link href={addHref} className={cn(buttonVariants({ variant: "secondary", size: "icon" }), "mb-3")} aria-label="Add trade" />}>
            <Plus aria-hidden strokeWidth={2} />
          </TooltipTrigger>
          <TooltipContent side="right">Add trade</TooltipContent>
        </Tooltip>
      ) : (
        <Link href={addHref} className={cn(buttonVariants({ variant: "secondary" }), "mb-3 w-full justify-start gap-3 px-2.5")}>
          <Plus aria-hidden strokeWidth={2} /> Add trade
        </Link>
      )}
      <ul className="flex flex-col gap-1">
        {shown(MAIN).map((item) => (
          <li key={item.id}>
            <NavLink item={item} active={item.id === active} collapsed={collapsed} variant={variant} />
          </li>
        ))}
      </ul>
      {secondary.length ? (
        <>
          <hr className="my-2 w-full self-stretch border-border" />
          <ul className="flex flex-col gap-1">
            {secondary.map((item) => (
              <li key={item.id}>
                <NavLink item={item} active={item.id === active} collapsed={collapsed} variant={variant} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {variant === "app" ? null : (
        <div className="mt-auto">
          <NavLink item={{ id: "help", label: "Help", icon: CircleHelp }} active={false} collapsed={collapsed} variant={variant} />
        </div>
      )}
    </nav>
  );
}
