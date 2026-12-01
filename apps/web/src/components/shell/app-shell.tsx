"use client";

import { useState, useSyncExternalStore, type ReactNode } from "react";
import type { SessionNow } from "./session-indicator";
import { Sidebar, type NavId } from "./sidebar";
import { TopBar } from "./top-bar";

/** Which links the shell uses: the design lab, or the real signed-in app. */
export type ShellVariant = "lab" | "app";

const STORAGE_KEY = "chartemis.sidebar.collapsed";

/**
 * The remembered rail state. localStorage when it is available, memory otherwise (storage can
 * be blocked); per user once settings exist.
 */
let memory = false;
const listeners = new Set<() => void>();

function readCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? memory : stored === "1";
  } catch {
    return memory;
  }
}

function writeCollapsed(value: boolean) {
  memory = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
  } catch {
    // Not remembered across visits, but the toggle still works.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export interface AppShellProps {
  /** The current nav item; null on screens outside the nav (Start My Day). */
  readonly active: NavId | null;
  /** The lab's fixed clock. Without it, the session moon follows the live UK time. */
  readonly now?: SessionNow;
  readonly variant?: ShellVariant;
  /** Forces the rail state on load (the lab's collapsed screen). Otherwise the last choice is used. */
  readonly collapsed?: boolean;
  /** Replaces the main sidebar (the Settings menu, design-direction §2.11). */
  readonly nav?: (collapsed: boolean) => ReactNode;
  readonly children: ReactNode;
}

/**
 * TradeZella's shell (design-direction §2.1) in the Chartemis skin: top bar, sidebar that
 * collapses to an icon rail, and the page on the background gradient.
 */
export function AppShell({ active, now, variant = "lab", collapsed: forced, nav, children }: AppShellProps) {
  const remembered = useSyncExternalStore(subscribe, readCollapsed, () => false);
  // The forced state holds until the first toggle; from then on the remembered state rules.
  const [override, setOverride] = useState(forced);
  const collapsed = override ?? remembered;

  function toggle() {
    writeCollapsed(!collapsed);
    setOverride(undefined);
  }

  return (
    <div className="flex min-h-screen flex-col">
      <div className="contents print:hidden">
        <TopBar now={now} variant={variant} collapsed={collapsed} onToggleSidebar={toggle} />
      </div>
      <div className="flex flex-1">
        <div className="contents print:hidden">{nav ? nav(collapsed) : <Sidebar active={active} collapsed={collapsed} variant={variant} />}</div>
        <main className="min-w-0 flex-1 px-6 py-6">{children}</main>
      </div>
    </div>
  );
}
