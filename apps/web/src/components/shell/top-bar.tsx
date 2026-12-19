"use client";

import { Bell, Menu, User } from "lucide-react";
import { type ReactNode, type Ref } from "react";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { AccountMenuItems } from "./account-menu";
import type { ShellVariant } from "./app-shell";
import type { SessionNow } from "./session-indicator";
import { ShellSessionIndicator } from "./session-settings";
import { StreakIndicator } from "./streak-indicator";
import { usePremiumDesign } from "./use-premium-design";

/**
 * design-direction §2.1: hamburger, logo, then session moon phase, notifications, theme toggle
 * and avatar. Under V3B (Premium), eligible routes also mount the account selector (or Backtesting
 * scope pill) beside the logo, prioritizing account identity on 375px phones with a mark-only logo.
 */
export function TopBar({
  ref,
  now,
  variant = "lab",
  collapsed,
  narrow = false,
  drawerOpen = false,
  inert = false,
  hasSlot,
  headerAccount,
  headerScope,
  onToggleSidebar,
}: {
  ref?: Ref<HTMLButtonElement>;
  now?: SessionNow;
  variant?: ShellVariant;
  collapsed: boolean;
  /** Below `md` (or `< 960px` under Premium) the button opens the menu as a drawer (V1.1 P0-8). */
  narrow?: boolean;
  drawerOpen?: boolean;
  inert?: boolean;
  /** Keep the streamed selector mounted even when an empty selection releases its space. */
  hasSlot: boolean;
  headerAccount?: ReactNode;
  /** Non-interactive scope pill (e.g. Backtesting) under Premium. */
  headerScope?: ReactNode;
  onToggleSidebar: () => void;
}) {
  const premium = usePremiumDesign();

  return (
    <header
      data-slot="top-bar"
      inert={inert || undefined}
      aria-hidden={inert || undefined}
      className={cn(
        "sticky top-0 z-50 flex h-14 shrink-0 items-center gap-0.5 bg-surface px-1.5 sm:gap-2 sm:px-3 md:static",
        premium && "min-[960px]:h-16 border-b border-hairline",
        hasSlot && "max-sm:gap-1.5",
      )}
    >
      <Button
        ref={ref}
        variant="ghost"
        size="icon"
        aria-label={narrow ? "Open the menu" : collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
        aria-expanded={narrow ? drawerOpen : !collapsed}
        aria-controls={narrow ? "app-menu" : undefined}
        onClick={onToggleSidebar}
      >
        <Menu aria-hidden strokeWidth={1.5} />
      </Button>
      <Logo
        size={24}
        className={cn(
          "max-sm:gap-1.5",
          premium && !hasSlot && "max-sm:[&_.type-wordmark]:text-[19px]",
          hasSlot && "max-md:gap-0 max-md:[&_.type-wordmark]:hidden",
        )}
      />
      {headerAccount || headerScope ? (
        <div hidden={!hasSlot} className="flex min-w-0 flex-1 items-center gap-2 md:ml-1 md:mr-2 md:flex-initial">
          <span aria-hidden className="hidden h-5 w-px shrink-0 bg-hairline md:block" />
          <div className="min-w-0 max-md:flex-1">{headerAccount ?? headerScope}</div>
        </div>
      ) : null}
      <div
        className={cn(
          "ml-auto flex shrink-0 items-center gap-1.5 sm:gap-1 sm:pointer-coarse:gap-4",
          premium && "sm:gap-1.5 sm:pointer-coarse:gap-5",
        )}
      >
        {/* Below 768px with a header account/scope slot, Session & Streak live in the mobile drawer so account identity never overlaps or squeezes. */}
        {hasSlot ? (
          <div className="hidden items-center gap-1.5 md:flex md:pointer-coarse:gap-5">
            <ShellSessionIndicator now={now} />
            <StreakIndicator />
          </div>
        ) : (
          <>
            <ShellSessionIndicator now={now} />
            <StreakIndicator />
          </>
        )}
        {/* Notifications aren't built: hidden in the live app and under Premium (no empty controls). */}
        {variant === "app" || premium ? null : (
          <Button variant="ghost" size="icon" aria-label="Notifications, none unread" className="max-sm:hidden">
            <Bell aria-hidden strokeWidth={1.5} />
          </Button>
        )}
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account menu" className="max-sm:ml-1.5" />}>
            <User aria-hidden strokeWidth={1.5} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <AccountMenuItems variant={variant} />
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
