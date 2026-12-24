"use client";

import { focusContent } from "./focus-content";
import { RouteLoader } from "./route-loader";
import { X } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { Logo } from "@/components/glyphs/logo-mark";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SelectionValue } from "@/lib/accounts/selection";
import { HeaderAccountSlotProvider, type ResolvedAccountMeta } from "./header-account-slot";
import type { SessionNow } from "./session-indicator";
import { ShellSessionIndicator } from "./session-settings";
import { CommandPalette } from "./command-palette";
import { Sidebar, type NavId } from "./sidebar";
import { PAGE_GUTTER, PAGE_WIDTH } from "./page-width";
import { StreakIndicator } from "./streak-indicator";
import { TopBar } from "./top-bar";
import { useLiveShell, usePremiumDesign } from "./use-premium-design";

/** Which links the shell uses: the design lab, or the real signed-in app. */
export type ShellVariant = "lab" | "app";

const STORAGE_KEY = "chartemis.sidebar.collapsed";
const PREMIUM_STORAGE_KEY = "chartemis.premium.sidebar.collapsed";

/**
 * Isolated remembered rail stores: one for live/default, one for the Premium lab shell.
 * localStorage when available, in-memory fallback when storage is blocked.
 */
function createCollapsedStore(storageKey: string) {
  let memory = false;
  let writeFailed = false;
  const listeners = new Set<() => void>();

  function read(): boolean {
    if (writeFailed) return memory;
    try {
      const stored = window.localStorage.getItem(storageKey);
      return stored === null ? memory : stored === "1";
    } catch {
      return memory;
    }
  }

  function write(value: boolean) {
    memory = value;
    try {
      window.localStorage.setItem(storageKey, value ? "1" : "0");
      writeFailed = false;
    } catch {
      // Storage writes failed (e.g. read-only / quota): keep in-memory state authoritative for this session.
      writeFailed = true;
    }
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { read, write, subscribe };
}

const defaultStore = createCollapsedStore(STORAGE_KEY);
const premiumStore = createCollapsedStore(PREMIUM_STORAGE_KEY);

/** Below Tailwind's `md` (768px) the sidebar is a drawer (V1.1 P0-8, the mobile floor). */
const NARROW = "(max-width: 767.98px)";
/** Tablet / small laptop band (1024–1279px) where Reports auto-collapses the main rail (P1-6 / D5). */
const COMPACT_DESKTOP = "(min-width: 1024px) and (max-width: 1279.98px)";

/** Premium V3A breakpoints: drawer below 960px, default collapsed rail at 960–1279.98px. */
const PREMIUM_NARROW = "(max-width: 959.98px)";
const PREMIUM_RAIL_DEFAULT = "(min-width: 960px) and (max-width: 1279.98px)";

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
const subscribePremiumNarrow = subscribeMedia(PREMIUM_NARROW);
const subscribePremiumRailDefault = subscribeMedia(PREMIUM_RAIL_DEFAULT);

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
  readonly nav?: (collapsed: boolean, options?: { readonly inDrawer?: boolean }) => ReactNode;
  /** Relocated live account selector (or Skeleton) rendered in TopBar under Premium on eligible routes. */
  readonly headerAccount?: ReactNode;
  /** Non-interactive scope pill (e.g. Backtesting) rendered in TopBar under Premium. */
  readonly headerScope?: ReactNode;
  /** How wide the content may grow on the signed-in pages. */
  readonly width?: keyof typeof PAGE_WIDTH;
  readonly children: ReactNode;
}

/**
 * TradeZella's shell (design-direction §2.1) in the Chartemis skin: top bar, sidebar that
 * collapses to an icon rail, and the page on the background gradient.
 */
export function AppShell({ active, now, variant = "lab", collapsed: forced, collapseAtLg = false, nav, headerAccount, headerScope, width = "data", children }: AppShellProps) {
  const premium = usePremiumDesign();
  const live = useLiveShell();
  // Screen-scoped fixture selection preserved across Premium switch toggles within this AppShell mount.
  const [screenSelection, setScreenSelection] = useState<SelectionValue | null>(null);
  const [resolvedMeta, setResolvedMeta] = useState<ResolvedAccountMeta | null>(null);
  const [empty, setEmpty] = useState(false);
  const hasHeaderSlot = premium && Boolean((headerAccount && !empty) || headerScope);
  const accountRelocated = premium && Boolean(headerAccount || headerScope);

  const remembered = useSyncExternalStore(defaultStore.subscribe, defaultStore.read, () => false);
  const premiumRemembered = useSyncExternalStore(premiumStore.subscribe, premiumStore.read, () => false);

  const compactDesktop = useSyncExternalStore(
    subscribeCompactDesktop,
    () => window.matchMedia(COMPACT_DESKTOP).matches,
    () => false,
  );
  const premiumRailDefault = useSyncExternalStore(
    subscribePremiumRailDefault,
    () => window.matchMedia(PREMIUM_RAIL_DEFAULT).matches,
    () => false,
  );

  // The forced state holds until the first toggle; from then on the remembered state rules.
  const [override, setOverride] = useState(forced);
  const [userToggled, setUserToggled] = useState(false);
  // In-session override for the 960–1279px rail-default band; never overwrites remembered >=1280px preference.
  const [bandOverride, setBandOverride] = useState<boolean | null>(null);
  if (bandOverride !== null && (!premium || !premiumRailDefault)) setBandOverride(null);

  const autoCollapsed = collapseAtLg && compactDesktop && !userToggled;
  const collapsed = premium
    ? (override ?? (premiumRailDefault ? (bandOverride ?? true) : live ? remembered : premiumRemembered))
    : (override ?? (autoCollapsed ? true : remembered));

  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const legacyNarrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
  const premiumNarrow = useSyncExternalStore(subscribePremiumNarrow, () => window.matchMedia(PREMIUM_NARROW).matches, () => false);
  const narrow = premium ? premiumNarrow : legacyNarrow;

  const [drawer, setDrawer] = useState(false);
  // Widening the window closes it, so it never reopens by itself on the way back.
  if (drawer && !narrow) setDrawer(false);
  const open = narrow && drawer;
  const menuButton = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const button = menuButton.current;
    (
      drawerRef.current?.querySelector<HTMLElement>("nav a[href]") ??
      drawerRef.current?.querySelector<HTMLElement>("a[href]") ??
      drawerRef.current?.querySelector<HTMLElement>("button")
    )?.focus();
    // The page behind doesn't scroll while the drawer is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      // If a nested visible overlay (Profile menu, CommandPalette dialog, alertdialog) is open, let it handle Escape and Tab first.
      const isVisibleOpen = (el: Element) =>
        el.getBoundingClientRect().width > 0 && !el.hasAttribute("data-closed");
      const hasNestedOverlay =
        [...document.querySelectorAll('[role="menu"]')].some(isVisibleOpen) ||
        [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(
          (el) => el !== drawerRef.current && !drawerRef.current?.contains(el) && isVisibleOpen(el),
        );
      if (event.key === "Escape") {
        if (event.defaultPrevented || hasNestedOverlay) return;
        return setDrawer(false);
      }
      if (event.key !== "Tab" || hasNestedOverlay) return;
      // Tab stays strictly inside visible focusable controls of the modal drawer (TopBar and main are inert).
      const stops = [...(drawerRef.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), [tabindex='0']") ?? [])].filter(
        (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden",
      );
      if (!stops.length) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : at === stops.length - 1 ? 0 : at + 1;
      event.preventDefault();
      stops[next]?.focus();
    }
    // Capture phase ensures nestedMenuOpen is inspected before Base UI closes the menu synchronously on Escape.
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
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
    if (premium) {
      if (premiumRailDefault) {
        setBandOverride(!collapsed);
      } else {
        (live ? defaultStore : premiumStore).write(!collapsed);
      }
      setOverride(undefined);
      return;
    }
    defaultStore.write(!collapsed);
    setOverride(undefined);
    setUserToggled(true);
  }

  // In the drawer the menu is always full width, with its labels.
  const shown = narrow ? false : collapsed;
  return (
    <HeaderAccountSlotProvider
      relocated={accountRelocated}
      setEmpty={setEmpty}
      selection={screenSelection}
      setSelection={setScreenSelection}
      resolved={resolvedMeta}
      setResolved={setResolvedMeta}
    >
      <div className="flex min-h-screen flex-col">
        <a
          href="#content"
          inert={open}
          onClick={(event) => {
            // Focus only: the address, and the way Back, stay as they were.
            event.preventDefault();
            focusContent(mainRef.current);
          }}
          className={cn(buttonVariants({ variant: "outline" }), "sr-only bg-surface focus-visible:not-sr-only focus-visible:fixed focus-visible:top-2 focus-visible:left-2 focus-visible:z-60 focus-visible:inline-flex focus-visible:px-3 print:hidden")}
        >
          Skip to content
        </a>
        <div className="contents print:hidden">
          <TopBar
            ref={menuButton}
            now={now}
            variant={variant}
            collapsed={collapsed}
            narrow={narrow}
            drawerOpen={open}
            inert={open}
            hasSlot={hasHeaderSlot}
            headerAccount={premium ? headerAccount : undefined}
            headerScope={premium ? headerScope : undefined}
            onToggleSidebar={toggle}
          />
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
              "flex print:hidden",
              premium
                ? cn(
                    "max-[959.98px]:fixed max-[959.98px]:inset-y-0 max-[959.98px]:left-0 max-[959.98px]:z-50 max-[959.98px]:w-[320px] max-[959.98px]:max-w-[calc(100vw-3rem)] max-[959.98px]:flex-col max-[959.98px]:overflow-y-auto max-[959.98px]:bg-surface max-[959.98px]:shadow-pop",
                    !open && "max-[959.98px]:hidden",
                  )
                : cn(
                    "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:flex-col max-md:overflow-y-auto max-md:bg-surface max-md:shadow-lg",
                    !open && "max-md:hidden",
                  ),
            )}
          >
            {open ? (
              <div
                className={cn(
                  "flex h-14 shrink-0 items-center justify-between border-b px-3",
                  premium ? "border-hairline min-[960px]:hidden" : "border-border md:hidden",
                )}
              >
                <Logo size={24} />
                <Button variant="ghost" size="icon" aria-label="Close the menu" onClick={() => setDrawer(false)}>
                  <X aria-hidden strokeWidth={1.5} />
                </Button>
              </div>
            ) : null}
            {open && hasHeaderSlot ? (
              <div
                aria-label="Session and streak"
                className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline px-3 py-2 md:hidden"
              >
                <ShellSessionIndicator now={now} alwaysShowLabel />
                <StreakIndicator />
              </div>
            ) : null}
            {nav ? (
              nav(shown, { inDrawer: open })
            ) : (
              <Sidebar active={active} collapsed={shown} variant={variant} inDrawer={open} onNavigate={() => setDrawer(false)} />
            )}
          </div>
          {open ? (
            <div
              aria-hidden
              className={cn("fixed inset-0 z-40 bg-background/70 print:hidden", premium ? "min-[960px]:hidden" : "md:hidden")}
              onClick={() => setDrawer(false)}
            />
          ) : null}
          <main
            ref={mainRef}
            id="content"
            inert={open}
            className={cn("relative min-w-0 outline-none flex-1", premium ? "px-4 py-4 min-[960px]:px-6 min-[960px]:py-6" : "px-4 py-4 md:px-6 md:py-6")}
          >
            {!live && hasHeaderSlot && resolvedMeta ? (
              <CurrencyProvider value={resolvedMeta.currency === "USD" || resolvedMeta.currency === "mixed" ? resolvedMeta.currency : null}>
                {children}
              </CurrencyProvider>
            ) : live ? (
              <div className={PAGE_GUTTER}>
                <div data-page-width={width} className={PAGE_WIDTH[width]}>
                  {children}
                </div>
              </div>
            ) : (
              children
            )}
            <RouteLoader />
          </main>
          {/* After hydration only: the dialog's ids must not shift the server-rendered shell. */}
          {/* The lab twins draw the app's shell, but their palette and shortcuts stay in the lab (read after hydration, so prerendering never needs the path). */}
          {hydrated ? <CommandPalette variant={window.location.pathname.startsWith("/lab") ? "lab" : variant} /> : null}
        </div>
      </div>
    </HeaderAccountSlotProvider>
  );
}
