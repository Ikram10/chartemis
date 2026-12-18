"use client";

/**
 * The top bar's session moon reads the user's own clock and sessions (3R-ii-a-3), never a
 * template. The real app passes a promise from the `(app)` layout, so the read streams in behind
 * the page; the lab passes its fixture settings. With no sessions saved, the moon is not shown.
 */
import { createContext, Suspense, use, useContext, type ReactNode } from "react";
import { LiveSessionIndicator } from "./live-session-indicator";
import { SessionIndicator, type IndicatorSettings, type SessionNow } from "./session-indicator";

export type ShellSessionSettings = IndicatorSettings | null | Promise<IndicatorSettings | null>;

const SessionSettingsContext = createContext<ShellSessionSettings>(null);

export function SessionSettingsProvider({ settings, children }: { settings: ShellSessionSettings; children: ReactNode }) {
  return <SessionSettingsContext.Provider value={settings}>{children}</SessionSettingsContext.Provider>;
}

function Indicator({ settings, now, alwaysShowLabel }: { settings: IndicatorSettings | null; now?: SessionNow; alwaysShowLabel?: boolean }) {
  if (!settings || settings.sessions.length === 0) return null;
  return now ? <SessionIndicator now={now} settings={settings} alwaysShowLabel={alwaysShowLabel} /> : <LiveSessionIndicator settings={settings} />;
}

function FromPromise({ promise, now, alwaysShowLabel }: { promise: Promise<IndicatorSettings | null>; now?: SessionNow; alwaysShowLabel?: boolean }) {
  return <Indicator settings={use(promise)} now={now} alwaysShowLabel={alwaysShowLabel} />;
}

/** The session moon for the top bar, on the lab's fixed clock when `now` is given. */
export function ShellSessionIndicator({ now, alwaysShowLabel = false }: { now?: SessionNow; alwaysShowLabel?: boolean }) {
  const value = useContext(SessionSettingsContext);
  if (!value) return null;
  if (typeof (value as PromiseLike<unknown>).then === "function")
    return (
      // Nothing while it loads: an empty slot the moon's width would only pop.
      <Suspense fallback={null}>
        <FromPromise promise={value as Promise<IndicatorSettings | null>} now={now} alwaysShowLabel={alwaysShowLabel} />
      </Suspense>
    );
  return <Indicator settings={value as IndicatorSettings} now={now} alwaysShowLabel={alwaysShowLabel} />;
}
