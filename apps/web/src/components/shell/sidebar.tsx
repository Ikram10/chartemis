"use client";

import { RoutePending } from "./route-loader";
import {
  ArrowUpRight,
  CalendarCheck,
  CalendarDays,
  ChartColumn,
  ChartLine,
  CircleHelp,
  ClipboardCheck,
  History,
  LayoutDashboard,
  NotebookPen,
  Plus,
  Settings,
  Sun,
  Target,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { AccountMenuItems } from "./account-menu";
import type { ShellVariant } from "./app-shell";
import { useIsLabRoute } from "./lab-route";
import {
  formatPendingGradeBadge,
  pendingGradeLabel,
  pendingGradeTooltip,
  usePendingGradeCount,
} from "./pending-grade";
import { usePremiumDesign } from "./use-premium-design";

export type NavId =
  | "dashboard"
  | "today"
  | "trades"
  | "grade"
  | "notebook"
  | "reports"
  | "strategies"
  | "backtest"
  | "accounts"
  | "progress"
  | "review"
  | "help";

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

/** V3A grouped navigation (premium-overhaul.md §C): daily workflow · analysis & review · lab & accounts. */
const PREMIUM_GROUPS: readonly (readonly NavItem[])[] = [
  [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: "/lab/dashboard" },
    { id: "today", label: "Today", icon: Sun, href: "/lab/app-shell/day" as Route },
    { id: "trades", label: "Trades", icon: CalendarDays, href: "/lab/trades/day" },
    { id: "grade", label: "Grade", icon: ClipboardCheck, href: "/lab/grade" },
    { id: "notebook", label: "Notebook", icon: NotebookPen, href: "/lab/notebook" },
  ],
  [
    { id: "reports", label: "Reports", icon: ChartColumn, href: "/lab/reports/performance" },
    { id: "strategies", label: "Models", icon: Target, href: "/lab/models" },
    { id: "progress", label: "Progress", icon: ChartLine, href: "/lab/progress" },
    { id: "review", label: "Weekly review", icon: CalendarCheck, href: "/lab/review" as Route },
  ],
  [
    { id: "backtest", label: "Backtesting", icon: History, href: "/lab/backtest" as Route },
    { id: "accounts", label: "Trading accounts", icon: Wallet, href: "/lab/settings/accounts", settingsCue: true },
  ],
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

function NavLink({
  item,
  active,
  collapsed,
  variant,
  premium,
  pendingGrade,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  variant: ShellVariant;
  premium: boolean;
  pendingGrade: number | null;
}) {
  const Icon = item.icon;
  const href = variant === "app" ? APP_HREFS[item.id] : item.href;
  const isGrade = premium && item.id === "grade";
  const badgeText = isGrade ? formatPendingGradeBadge(pendingGrade) : null;

  const classes = premium
    ? cn(
        "relative flex h-11 items-center gap-3 rounded-md px-3 text-[13px] leading-[18px] outline-none transition-colors focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        collapsed && "w-11 justify-center px-0",
        active
          ? "bg-(--ct-nav-active) font-medium text-foreground shadow-[inset_3px_0_0_0_var(--ct-brass)]"
          : href
            ? "font-normal text-muted-foreground hover:bg-(--ct-state-hover) hover:text-foreground"
            : "cursor-default font-normal text-muted-foreground",
      )
    : cn(
        "type-body flex h-9 items-center gap-3 rounded-md px-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        collapsed && "w-9 justify-center px-0",
        active
          ? "bg-raised font-medium text-primary shadow-[inset_2px_0_0_0_var(--ct-brass)]"
          : href
            ? "text-muted-foreground hover:bg-raised hover:text-foreground"
            : "cursor-default text-muted-foreground",
      );

  const body = (
    <>
      <Icon aria-hidden strokeWidth={1.5} className={cn("size-[18px] shrink-0", !href && collapsed && "opacity-60")} />
      <span className={cn("truncate", collapsed && "sr-only")}>{item.label}</span>
      {badgeText && !collapsed ? (
        <span
          data-slot="grade-pending-badge"
          className="ml-auto inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-raised px-1.5 text-[12px] leading-none font-medium tabular-nums text-foreground"
        >
          {badgeText}
          <span className="sr-only"> pending</span>
        </span>
      ) : null}
      {badgeText && collapsed ? (
        <span
          aria-hidden
          data-slot="grade-pending-badge"
          className="pointer-events-none absolute top-0.5 right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-raised px-1 text-[10px] leading-none font-medium tabular-nums text-foreground ring-1 ring-border"
        >
          {badgeText}
        </span>
      ) : null}
      {!href && !collapsed ? <span className="type-micro ml-auto shrink-0 text-muted-foreground">Soon</span> : null}
      {href && item.settingsCue && !collapsed ? (
        <span aria-hidden title="Opens in Settings" className="ml-auto inline-flex shrink-0 items-center gap-0.5 text-muted-foreground">
          <Settings strokeWidth={1.5} className="size-3.5" />
          <ArrowUpRight strokeWidth={1.5} className="size-3" />
        </span>
      ) : null}
    </>
  );

  const accessibleLabel = isGrade && badgeText && collapsed ? pendingGradeLabel(pendingGrade) : undefined;

  // Screens not yet built in the lab are shown, but cannot be followed.
  const element = href ? (
    <Link href={href} aria-current={active ? "page" : undefined} aria-label={accessibleLabel} className={classes}>
      {body}
      <RoutePending />
    </Link>
  ) : (
    <span role="link" aria-disabled="true" tabIndex={collapsed ? 0 : -1} className={classes}>
      {body}
    </span>
  );
  if (!collapsed) return element;
  const tooltipText = isGrade
    ? pendingGradeTooltip(pendingGrade)
    : href
      ? item.settingsCue
        ? `${item.label} · Settings`
        : item.label
      : `${item.label} (coming soon)`;
  return (
    <Tooltip>
      <TooltipTrigger render={element} />
      <TooltipContent side="right">{tooltipText}</TooltipContent>
    </Tooltip>
  );
}

export function Sidebar({
  active,
  collapsed,
  variant = "lab",
  inDrawer = false,
  onNavigate,
}: {
  active: NavId | null;
  collapsed: boolean;
  variant?: ShellVariant;
  inDrawer?: boolean;
  onNavigate?: () => void;
}) {
  const premium = usePremiumDesign();
  const isLabRoute = useIsLabRoute();
  const pendingGrade = usePendingGradeCount();
  const shown = (items: readonly NavItem[]) => (variant === "app" ? items.filter((i) => APP_HREFS[i.id]) : items);
  const addHref = (variant === "app" ? "/add-trade" : "/lab/add-trade") as Route;

  if (premium) {
    const groups = PREMIUM_GROUPS.map(shown).filter((group) => group.length > 0);
    const settingsHref = (variant === "app" && !isLabRoute ? "/settings/accounts" : "/lab/settings/accounts") as Route;
    const footerRowClasses = cn(
      "flex h-11 items-center gap-3 rounded-md px-3 text-[13px] leading-[18px] font-normal text-muted-foreground outline-none transition-colors hover:bg-(--ct-state-hover) hover:text-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
      collapsed ? "w-11 justify-center px-0" : "w-full",
    );

    const settingsLink = (
      <Link href={settingsHref} className={footerRowClasses}>
        <Settings aria-hidden strokeWidth={1.5} className="size-[18px] shrink-0" />
        <span className={cn("truncate", collapsed && "sr-only")}>Settings</span>
        <RoutePending />
      </Link>
    );

    return (
      <nav
        aria-label="Main"
        className={cn(
          "flex flex-1 shrink-0 flex-col gap-1 bg-surface px-3 py-4 transition-[width] duration-200 ease-out motion-reduce:transition-none",
          inDrawer ? "w-full" : cn("border-r border-hairline", collapsed ? "w-[68px] items-center" : "w-[248px]"),
        )}
      >
        {/* Add trade: Option B 32px visual height with 44x44px coarse hit area (1px border -> 30px padding box -> -7px inset). */}
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  href={addHref}
                  aria-label="Add trade"
                  className={cn(
                    buttonVariants({ variant: "secondary", size: "icon-lg" }),
                    "relative mb-3 size-8 sm:size-8 max-sm:after:absolute max-sm:after:-inset-[7px] pointer-coarse:after:absolute pointer-coarse:after:-inset-[7px] sm:pointer-coarse:after:absolute sm:pointer-coarse:after:-inset-[7px]",
                  )}
                />
              }
            >
              <Plus aria-hidden strokeWidth={2} />
            </TooltipTrigger>
            <TooltipContent side="right">Add trade</TooltipContent>
          </Tooltip>
        ) : (
          <Link
            href={addHref}
            className={cn(
              buttonVariants({ variant: "secondary", size: "lg" }),
              "relative mb-3 h-8 w-full justify-start gap-2.5 px-3 max-sm:min-h-0 max-sm:min-w-0 pointer-coarse:min-h-0 pointer-coarse:min-w-0 max-sm:after:absolute max-sm:after:-inset-y-[7px] max-sm:after:-inset-x-px pointer-coarse:after:absolute pointer-coarse:after:-inset-y-[7px] pointer-coarse:after:-inset-x-px",
            )}
          >
            <Plus aria-hidden strokeWidth={2} /> Add trade
          </Link>
        )}

        {groups.map((group, index) => (
          <div key={group[0]!.id} className={cn("flex w-full flex-col gap-1", collapsed && "items-center")}>
            {index > 0 ? <hr className="my-2 w-full self-stretch border-hairline" /> : null}
            <ul className={cn("flex w-full flex-col gap-1", collapsed && "items-center")}>
              {group.map((item) => (
                <li key={item.id} className={collapsed ? undefined : "w-full"}>
                  <NavLink
                    item={item}
                    active={item.id === active}
                    collapsed={collapsed}
                    variant={variant}
                    premium
                    pendingGrade={pendingGrade}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className={cn("mt-auto flex w-full flex-col gap-1 border-t border-hairline pt-2", collapsed && "items-center")}>
          {collapsed ? (
            <Tooltip>
              <TooltipTrigger render={settingsLink} />
              <TooltipContent side="right">Settings</TooltipContent>
            </Tooltip>
          ) : (
            settingsLink
          )}

          <DropdownMenu>
            {collapsed ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <DropdownMenuTrigger
                      render={<button type="button" aria-label="Profile" className={footerRowClasses} />}
                    />
                  }
                >
                  <User aria-hidden strokeWidth={1.5} className="size-[18px] shrink-0" />
                  <span className="sr-only">Profile</span>
                </TooltipTrigger>
                <TooltipContent side="right">Profile</TooltipContent>
              </Tooltip>
            ) : (
              <DropdownMenuTrigger render={<button type="button" className={footerRowClasses} />}>
                <User aria-hidden strokeWidth={1.5} className="size-[18px] shrink-0" />
                <span className="truncate">Profile</span>
              </DropdownMenuTrigger>
            )}
            <DropdownMenuContent side={inDrawer ? "top" : collapsed ? "right" : "top"} align="start" className="min-w-44">
              <AccountMenuItems variant={variant} onNavigate={onNavigate} />
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>
    );
  }

  const secondary = shown(SECONDARY);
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
          <TooltipTrigger
            render={
              <Link
                href={addHref}
                className={cn(buttonVariants({ variant: "secondary", size: "icon" }), "mb-3")}
                aria-label="Add trade"
              />
            }
          >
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
            <NavLink item={item} active={item.id === active} collapsed={collapsed} variant={variant} premium={false} pendingGrade={null} />
          </li>
        ))}
      </ul>
      {secondary.length ? (
        <>
          <hr className="my-2 w-full self-stretch border-border" />
          <ul className="flex flex-col gap-1">
            {secondary.map((item) => (
              <li key={item.id}>
                <NavLink item={item} active={item.id === active} collapsed={collapsed} variant={variant} premium={false} pendingGrade={null} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {variant === "app" ? null : (
        <div className="mt-auto">
          <NavLink item={{ id: "help", label: "Help", icon: CircleHelp }} active={false} collapsed={collapsed} variant={variant} premium={false} pendingGrade={null} />
        </div>
      )}
    </nav>
  );
}
