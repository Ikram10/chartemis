"use client";

import { useLinkStatus } from "next/link";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Loader } from "@/components/states";

/** How long a page may take before the loader shows (D10): quicker than this, nothing flashes. */
export const ROUTE_LOADER_DELAY_MS = 300;

const pending = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Inside a menu link: tells the shell while that link's page is still on its way. Draws nothing. */
export function RoutePending() {
  const { pending: waiting } = useLinkStatus();
  const id = useId();
  useEffect(() => {
    if (!waiting) return;
    pending.add(id);
    emit();
    return () => {
      pending.delete(id);
      emit();
    };
  }, [waiting, id]);
  return null;
}

/**
 * The arrow loader over the page you are leaving, once a menu link has taken 300 ms (D10). The menu
 * and top bar stay usable, so you can still go somewhere else. Loading inside a page keeps its own
 * shaped placeholders.
 */
export function RouteLoader() {
  const waiting = useSyncExternalStore(subscribe, () => pending.size > 0, () => false);
  return waiting ? <DelayedLoader /> : null;
}

function DelayedLoader() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), ROUTE_LOADER_DELAY_MS);
    return () => clearTimeout(t);
  }, []);
  if (!shown) return null;
  return (
    <div data-slot="route-loader" className="absolute inset-0 z-30 bg-background print:hidden">
      <div className="sticky top-0 flex h-[70vh] items-center justify-center">
        <Loader />
      </div>
    </div>
  );
}
