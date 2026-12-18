"use client";

import { Bell, LogOut, Menu, Settings, User } from "lucide-react";
import Link from "next/link";
import { startTransition, type Ref } from "react";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";
import { setColourBlindPnl, useColourBlindPnl } from "@/lib/pnl-palette";
import type { ShellVariant } from "./app-shell";
import type { SessionNow } from "./session-indicator";
import { ShellSessionIndicator } from "./session-settings";
import { StreakIndicator } from "./streak-indicator";

/**
 * design-direction §2.1: hamburger, logo, then session moon phase, notifications, theme toggle
 * and avatar. No AI chip in V1. Settings sits in the avatar menu (Ikram, 18 Nov 2026).
 */
export function TopBar({
  ref,
  now,
  variant = "lab",
  collapsed,
  narrow = false,
  drawerOpen = false,
  inert = false,
  onToggleSidebar,
}: {
  ref?: Ref<HTMLButtonElement>;
  now?: SessionNow;
  variant?: ShellVariant;
  collapsed: boolean;
  /** Below `md` the button opens the menu as a drawer (V1.1 P0-8). */
  narrow?: boolean;
  drawerOpen?: boolean;
  inert?: boolean;
  onToggleSidebar: () => void;
}) {
  const colourBlind = useColourBlindPnl();
  return (
    <header inert={inert || undefined} aria-hidden={inert || undefined} className="sticky top-0 z-50 flex h-14 shrink-0 items-center gap-1 bg-surface px-2 sm:gap-2 sm:px-3 md:static in-data-[design=premium]:max-sm:gap-0.5 in-data-[design=premium]:max-sm:px-1.5">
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
      <Logo size={24} className="in-data-[design=premium]:max-sm:gap-1.5" />
      <div className="ml-auto flex items-center gap-0.5 sm:gap-1 in-data-[design=premium]:max-sm:gap-1.5 in-data-[design=premium]:sm:pointer-coarse:gap-4">
        {/* The user's own sessions (3R-ii-a-3); none saved, no moon. */}
        <ShellSessionIndicator now={now} />
        {/* The discipline streak, linking to Progress (UI upgrade PR 2). */}
        <StreakIndicator />
        {/* Notifications aren't built: the app shows no bell until they work (3R-iv, no "Soon"). */}
        {variant === "app" ? null : (
          <Button variant="ghost" size="icon" aria-label="Notifications, none unread" className="max-sm:hidden">
            <Bell aria-hidden strokeWidth={1.5} />
          </Button>
        )}
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account menu" className="in-data-[design=premium]:max-sm:ml-1.5" />}>
            <User aria-hidden strokeWidth={1.5} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem render={<Link href={variant === "app" ? "/settings/accounts" : "/lab/settings/accounts"} />}>
              <Settings aria-hidden strokeWidth={1.5} /> Settings
            </DropdownMenuItem>
            <DropdownMenuCheckboxItem checked={colourBlind} onCheckedChange={(v) => setColourBlindPnl(!!v)}>
              Colour-blind gains and losses
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={variant === "app" ? () => startTransition(() => signOut()) : undefined}>
              <LogOut aria-hidden strokeWidth={1.5} /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
