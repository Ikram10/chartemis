"use client";

import { Bell, LogOut, Menu, Settings, User } from "lucide-react";
import Link from "next/link";
import { startTransition } from "react";
import { Logo } from "@/components/glyphs/logo-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth/actions";
import type { ShellVariant } from "./app-shell";
import { LiveSessionIndicator } from "./live-session-indicator";
import { SessionIndicator, type SessionNow } from "./session-indicator";
import { INTERIM_SETTINGS } from "@/lib/settings/template";

/**
 * design-direction §2.1: hamburger, logo, then session moon phase, notifications, theme toggle
 * and avatar. No AI chip in V1. Settings sits in the avatar menu (Ikram, 18 Nov 2026).
 */
export function TopBar({ now, variant = "lab", collapsed, onToggleSidebar }: { now?: SessionNow; variant?: ShellVariant; collapsed: boolean; onToggleSidebar: () => void }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 bg-surface px-3">
      <Button
        variant="ghost"
        size="icon"
        aria-label={collapsed ? "Expand the sidebar" : "Collapse the sidebar"}
        aria-expanded={!collapsed}
        onClick={onToggleSidebar}
      >
        <Menu aria-hidden strokeWidth={1.5} />
      </Button>
      <Logo size={24} />
      <div className="ml-auto flex items-center gap-1">
        {/* Ikram's sessions until each user's own settings load (3R-ii-a-3). */}
        {now ? <SessionIndicator now={now} settings={INTERIM_SETTINGS} /> : <LiveSessionIndicator settings={INTERIM_SETTINGS} />}
        <Button variant="ghost" size="icon" disabled={variant === "app"} aria-label={variant === "app" ? "Notifications (coming soon)" : "Notifications, none unread"}>
          <Bell aria-hidden strokeWidth={1.5} />
        </Button>
        <ThemeToggle />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account menu" />}>
            <User aria-hidden strokeWidth={1.5} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-44">
            <DropdownMenuItem render={<Link href={variant === "app" ? "/settings/accounts" : "/lab/settings/accounts"} />}>
              <Settings aria-hidden strokeWidth={1.5} /> Settings
            </DropdownMenuItem>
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
