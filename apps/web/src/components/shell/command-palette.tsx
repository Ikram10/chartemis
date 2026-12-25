"use client";

import { Search } from "lucide-react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { CHORD_KEYS, commandsFor, matchCommands, SINGLE_KEYS, shortcutAllowed, type Command, type CommandVariant } from "@/lib/shortcuts/commands";
import { cn } from "@/lib/utils";
import { KeyCaps } from "./shortcut-sheet";

/** Marks a page that uses plain letters itself (the grading panel, backtest workbench), so shell shortcuts pause. */
export const LOCAL_KEYS_ATTR = "data-local-keys";

/** How long G waits for its second key. */
const CHORD_MS = 1200;

/**
 * The command palette and the global shortcuts (V1.1 P1-6): Ctrl+K (⌘K) opens a search over every
 * screen and action, with no key hints (Ikram, 8 Dec 2026: keep the shortcuts, take them out of the
 * UI); N adds a trade, I imports, G then a letter goes to a screen, J / K step older / newer trades
 * or table rows. Only ? lists the keys, in the same palette.
 */
export function CommandPalette({ variant }: { variant: CommandVariant }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  /** True only when ? opened it: the one place the keys are listed. */
  const [showKeys, setShowKeys] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useMemo(() => commandsFor(variant), [variant]);
  const shown = useMemo(() => matchCommands(list, query), [list, query]);
  const listId = useId();
  const chord = useRef<number | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focusHeadingAfterNav = useRef(false);
  const previousFocus = useRef<HTMLElement | null>(null);

  /** Every way out: Esc, the backdrop and Ctrl+K clear the search and give focus back. */
  const close = () => {
    setOpen(false);
    setQuery("");
    setActive(0);
    requestAnimationFrame(() => {
      const el = previousFocus.current;
      previousFocus.current = null;
      if (el?.isConnected && !focusHeadingAfterNav.current) el.focus({ preventScroll: true });
    });
  };

  const go = (c: Command) => {
    setOpen(false);
    focusHeadingAfterNav.current = true;
    router.push(c.href as Route);
  };

  // After palette/shortcut navigation lands on a new route, move focus to the destination <h1> (P1-1).
  useEffect(() => {
    if (!focusHeadingAfterNav.current) return;
    focusHeadingAfterNav.current = false;
    const frame = requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>("main h1") ?? document.querySelector<HTMLElement>("main");
      if (!target) return;
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        // Over the ? list it switches to the plain search in place; over the search it closes.
        if (open && !showKeys) return close();
        if (!open) previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setShowKeys(false);
        setOpen(true);
        return;
      }
      const ownKeys = !!document.querySelector(`[${LOCAL_KEYS_ATTR}]`);
      if (!shortcutAllowed(e, e.target, ownKeys)) return;
      const k = e.key.toLowerCase();
      if (chord.current !== null) {
        window.clearTimeout(chord.current);
        chord.current = null;
        const id = CHORD_KEYS[k];
        const c = id ? list.find((x) => x.id === id) : undefined;
        if (c) {
          e.preventDefault();
          go(c);
        }
        return;
      }
      if (e.shiftKey && e.key !== "?") return;
      if (e.key === "?") {
        e.preventDefault();
        previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setQuery("");
        setShowKeys(true);
        setOpen(true);
        return;
      }
      if (k === "g") {
        chord.current = window.setTimeout(() => (chord.current = null), CHORD_MS);
        return;
      }
      if (k === "j" || k === "k") {
        const link = document.querySelector<HTMLAnchorElement>(`a[data-shortcut="${k === "j" ? "older" : "newer"}"]`);
        if (link) {
          e.preventDefault();
          link.click();
          return;
        }
        // A list of trades (UI upgrade PR 3): J and K move between its rows; Enter opens one.
        const rows = [...document.querySelectorAll<HTMLAnchorElement>("a[data-row-link]")].filter((a) => a.offsetParent !== null);
        if (rows.length) {
          e.preventDefault();
          const at = rows.indexOf(document.activeElement as HTMLAnchorElement);
          const next = rows[at < 0 ? (k === "j" ? 0 : rows.length - 1) : Math.min(Math.max(at + (k === "j" ? 1 : -1), 0), rows.length - 1)];
          next?.focus({ preventScroll: true });
          next?.scrollIntoView({ block: "nearest" });
        }
        return;
      }
      const id = SINGLE_KEYS[k];
      const c = id ? list.find((x) => x.id === id) : undefined;
      if (c) {
        e.preventDefault();
        go(c);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (chord.current !== null) window.clearTimeout(chord.current);
    };
    // `go` and `close` only close over router, refs and setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, router, open, showKeys]);

  const index = Math.min(active, Math.max(shown.length - 1, 0));
  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  const groups = (["Do", "Go to", "Settings"] as const).map((g) => ({ g, items: shown.map((c, i) => ({ c, i })).filter((x) => x.c.group === g) })).filter((x) => x.items.length);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setOpen(true);
        else close();
      }}
    >
      <DialogContent showCloseButton={false} className="top-[15vh] translate-y-0 gap-0 p-0 sm:max-w-lg" aria-describedby={undefined}>
        <DialogTitle className="sr-only">{showKeys ? "Keyboard shortcuts" : "Go to or do"}</DialogTitle>
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={shown.length ? `${listId}-${index}` : undefined}
            aria-label="Search screens and actions"
            placeholder="Search screens and actions…"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((index + 1) % Math.max(shown.length, 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((index - 1 + shown.length) % Math.max(shown.length, 1));
              } else if (e.key === "Enter" && shown[index]) {
                e.preventDefault();
                go(shown[index]);
              }
            }}
            className="type-body h-11 w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
        </div>
        <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-1.5">
          {groups.map(({ g, items }) => (
            <li key={g} role="presentation">
              <p className="type-micro px-2 pt-2 pb-1 text-muted-foreground">{g}</p>
              <ul role="presentation">
                {items.map(({ c, i }) => (
                  <li
                    key={c.id}
                    id={`${listId}-${i}`}
                    data-index={i}
                    role="option"
                    aria-selected={i === index}
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(c)}
                    className={cn("type-body flex h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2", i === index ? "bg-raised text-foreground" : "text-muted-foreground")}
                  >
                    <span className="truncate">{c.label}</span>
                    {showKeys && c.keys ? <KeyCaps keys={c.keys} /> : null}
                  </li>
                ))}
              </ul>
            </li>
          ))}
          {!shown.length ? <li className="type-body px-2 py-3 text-muted-foreground">Nothing matches “{query}”.</li> : null}
        </ul>
        {showKeys ? (
          <div className="type-micro flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <KeyCaps keys="↑ ↓" /> move
              <span aria-hidden>·</span>
              <KeyCaps keys="Enter" /> open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <KeyCaps keys="J K" /> next/prev trade
              <span aria-hidden>·</span>
              <KeyCaps keys="?" /> shortcuts
            </span>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
