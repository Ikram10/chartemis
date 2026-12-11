"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Logo } from "@/components/glyphs/logo-mark";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SessionNow } from "./session-indicator";
import { CommandPalette } from "./command-palette";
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

/** Below Tailwind's `md` (768px) the sidebar is a drawer (V1.1 P0-8, the mobile floor). */
const NARROW = "(max-width: 767.98px)";
/** Tablet / small laptop band (1024–1279px) where Reports auto-collapses the main rail (P1-6 / D5). */
const COMPACT_DESKTOP = "(min-width: 1024px) and (max-width: 1279.98px)";

const noop = () => () => {};

function subscribeMedia(queryText: string) {
  return (listener: () => void) => {
    const query = window.matchMedia(queryText);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  };
}
const subscribeNarrow = subscribeMedia(NARROW);
const subscribeCompactDesktop = subscribeMedia(COMPACT_DESKTOP);

export interface AppShellProps {
  /** The current nav item; null on screens outside the nav (Start My Day). */
  readonly active: NavId | null;
  /** The lab's fixed clock. Without it, the session moon follows the live UK time. */
  readonly now?: SessionNow;
  readonly variant?: ShellVariant;
  /** Forces the rail state on load (the lab's collapsed screen). Otherwise the last choice is used. */
  readonly collapsed?: boolean;
  /** Auto-collapse the main rail at 1024–1279px (e.g. Reports with a sub-nav, P1-6 / D5) until toggled. */
  readonly collapseAtLg?: boolean;
  /** Replaces the main sidebar (the Settings menu, design-direction §2.11). */
  readonly nav?: (collapsed: boolean) => ReactNode;
  readonly children: ReactNode;
}

/**
 * TradeZella's shell (design-direction §2.1) in the Chartemis skin: top bar, sidebar that
 * collapses to an icon rail, and the page on the background gradient.
 */
export function AppShell({ active, now, variant = "lab", collapsed: forced, collapseAtLg = false, nav, children }: AppShellProps) {
  const remembered = useSyncExternalStore(subscribe, readCollapsed, () => false);
  const compactDesktop = useSyncExternalStore(
    subscribeCompactDesktop,
    () => window.matchMedia(COMPACT_DESKTOP).matches,
    () => false,
  );
  // The forced state holds until the first toggle; from then on the remembered state rules.
  const [override, setOverride] = useState(forced);
  const [userToggled, setUserToggled] = useState(false);
  const autoCollapsed = collapseAtLg && compactDesktop && !userToggled;
  const collapsed = override ?? (autoCollapsed ? true : remembered);

  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
  const [drawer, setDrawer] = useState(false);
  // Widening the window closes it, so it never reopens by itself on the way back.
  if (drawer && !narrow) setDrawer(false);
  const open = narrow && drawer;
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const button = menuButton.current;
    (drawerRef.current?.querySelector<HTMLElement>("a[href]") ?? drawerRef.current?.querySelector<HTMLElement>("button"))?.focus();
    // The page behind doesn't scroll while the drawer is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") return setDrawer(false);
      if (event.key !== "Tab") return;
      // Tab stays strictly inside the modal drawer (TopBar and main are inert).
      const stops = [...(drawerRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), [tabindex='0']") ?? [])];
      if (!stops.length) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at === stops.length - 1 ? 0 : at + 1;
      event.preventDefault();
      stops[next]?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      // However it closed (Esc, the backdrop, a link), focus goes back to the menu button.
      if (button?.isConnected) button.focus({ preventScroll: true });
    };
  }, [open]);

  function toggle() {
    if (narrow) {
      setDrawer((value) => !value);
      return;
    }
    writeCollapsed(!collapsed);
    setOverride(undefined);
    setUserToggled(true);
  }

  // In the drawer the menu is always full width, with its labels.
  const shown = narrow ? false : collapsed;
  return (
    <div className="flex min-h-screen flex-col">
      <div className="contents print:hidden">
        <TopBar ref={menuButton} now={now} variant={variant} collapsed={collapsed} narrow={narrow} drawerOpen={open} inert={open} onToggleSidebar={toggle} />
      </div>
      <div className="flex flex-1">
        <div
          ref={drawerRef}
          id="app-menu"
          role={open ? "dialog" : undefined}
          aria-modal={open ? true : undefined}
          aria-label={open ? "Menu" : undefined}
          // A link followed in the drawer closes it (the shell reads no pathname, so pages still prerender).
          onClick={(event) => {
            if (open && (event.target as HTMLElement).closest("a[href]")) setDrawer(false);
          }}
          className={cn(
            "flex print:hidden max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:flex-col max-md:overflow-y-auto max-md:bg-surface max-md:shadow-lg",
            !open && "max-md:hidden",
          )}
        >
          {open ? (
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-3 md:hidden">
              <Logo size={24} />
              <Button variant="ghost" size="icon" aria-label="Close the menu" onClick={() => setDrawer(false)}>
                <X aria-hidden strokeWidth={1.5} />
              </Button>
            </div>
          ) : null}
          {nav ? nav(shown) : <Sidebar active={active} collapsed={shown} variant={variant} />}
        </div>
        {open ? <div aria-hidden className="fixed inset-0 z-40 bg-background/70 md:hidden print:hidden" onClick={() => setDrawer(false)} /> : null}
        <main inert={open} className="min-w-0 flex-1 px-4 py-4 md:px-6 md:py-6">
          {children}
        </main>
        {/* After hydration only: the dialog's ids must not shift the server-rendered shell. */}
        {/* The lab twins draw the app's shell, but their palette and shortcuts stay in the lab (read after hydration, so prerendering never needs the path). */}
        {hydrated ? <CommandPalette variant={window.location.pathname.startsWith("/lab") ? "lab" : variant} /> : null}
      </div>
    </div>
  );
}
