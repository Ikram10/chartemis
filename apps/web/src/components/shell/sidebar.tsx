"use client";

import {
  CalendarDays,
  ChartColumn,
  ChartLine,
  CircleHelp,
  LayoutDashboard,
  NotebookPen,
  Plus,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { ShellVariant } from "./app-shell";

export type NavId = "dashboard" | "trades" | "notebook" | "reports" | "strategies" | "accounts" | "progress" | "help";

interface NavItem {
  readonly id: NavId;
  readonly label: string;
  readonly icon: LucideIcon;
  /** Lab route, once that screen exists. */
  readonly href?: Route;
}

/**
 * design-direction §2.1, with Ikram's 18 Nov ruling (handoff Q10): Start My Day is a button under
 * the page header, Settings is in the avatar menu, and Resources is not in V1.
 */
const MAIN: readonly NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/lab/dashboard" },
  { id: "trades", label: "Trades", icon: CalendarDays, href: "/lab/trades/day" },
  { id: "notebook", label: "Notebook", icon: NotebookPen, href: "/lab/notebook" },
  { id: "reports", label: "Reports", icon: ChartColumn, href: "/lab/reports/performance" },
  { id: "strategies", label: "Models", icon: Target, href: "/lab/strategies" },
  { id: "accounts", label: "Trading accounts", icon: Wallet, href: "/lab/settings/accounts" },
];
/** Real screens built so far. Everything else shows in the sidebar as "Soon". */
const APP_HREFS: Partial<Record<NavId, Route>> = { dashboard: "/", strategies: "/models", accounts: "/settings/accounts" };

const SECONDARY: readonly NavItem[] = [{ id: "progress", label: "Progress Tracker", icon: ChartLine, href: "/lab/progress" }];

function NavLink({ item, active, collapsed, variant }: { item: NavItem; active: boolean; collapsed: boolean; variant: ShellVariant }) {
  const Icon = item.icon;
  const href = variant === "app" ? APP_HREFS[item.id] : item.href;
  const classes = cn(
    "type-body flex h-9 items-center gap-3 rounded-md px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
    collapsed && "w-9 justify-center px-0",
    active ? "bg-raised font-medium text-primary" : href ? "text-muted-foreground hover:bg-raised hover:text-foreground" : "cursor-default text-muted-foreground",
  );
  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.5} className={cn("size-[18px] shrink-0", !href && collapsed && "opacity-60")} />
      <span className={cn(collapsed && "sr-only")}>{item.label}</span>
      {!href && !collapsed ? <span className="type-micro ml-auto text-muted-foreground">Soon</span> : null}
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
      <TooltipContent side="right">{href ? item.label : `${item.label} (coming soon)`}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({ active, collapsed, variant = "lab" }: { active: NavId | null; collapsed: boolean; variant?: ShellVariant }) {
  return (
    <nav
      aria-label="Main"
      className={cn(
        "flex shrink-0 flex-col gap-1 bg-surface px-3 py-4 transition-[width] duration-200 ease-out motion-reduce:transition-none",
        collapsed ? "w-[60px] items-center px-2" : "w-60",
      )}
    >
      {variant === "app" ? (
        collapsed ? (
          <Tooltip>
            <TooltipTrigger render={<span tabIndex={0} role="button" aria-disabled="true" aria-label="Add trade (coming soon)" className="mb-3 inline-flex size-8 cursor-default items-center justify-center rounded-md border border-border bg-raised text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />}>
              <Plus aria-hidden strokeWidth={2} className="size-4" />
            </TooltipTrigger>
            <TooltipContent side="right">Add trade (coming soon)</TooltipContent>
          </Tooltip>
        ) : (
          <Button size="lg" disabled className="mb-3 w-full justify-center">
            <Plus aria-hidden strokeWidth={2} /> Add trade{" "}
            <span aria-hidden className="type-micro ml-1 font-normal">
              Soon
            </span>
            <span className="sr-only">(coming soon)</span>
          </Button>
        )
      ) : collapsed ? (
        <Tooltip>
          <TooltipTrigger render={<Link href="/lab/add-trade" className={cn(buttonVariants({ size: "icon" }), "mb-3")} aria-label="Add trade" />}>
            <Plus aria-hidden strokeWidth={2} />
          </TooltipTrigger>
          <TooltipContent side="right">Add trade</TooltipContent>
        </Tooltip>
      ) : (
        <Link href="/lab/add-trade" className={cn(buttonVariants({ size: "lg" }), "mb-3 w-full justify-center")}>
          <Plus aria-hidden strokeWidth={2} /> Add trade
        </Link>
      )}
      <ul className="flex flex-col gap-1">
        {MAIN.map((item) => (
          <li key={item.id}>
            <NavLink item={item} active={item.id === active} collapsed={collapsed} variant={variant} />
          </li>
        ))}
      </ul>
      <hr className="my-2 w-full self-stretch border-border" />
      <ul className="flex flex-col gap-1">
        {SECONDARY.map((item) => (
          <li key={item.id}>
            <NavLink item={item} active={item.id === active} collapsed={collapsed} variant={variant} />
          </li>
        ))}
      </ul>
      <div className="mt-auto">
        <NavLink item={{ id: "help", label: "Help", icon: CircleHelp }} active={false} collapsed={collapsed} variant={variant} />
      </div>
    </nav>
  );
}
