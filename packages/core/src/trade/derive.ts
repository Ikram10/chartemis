/**
 * Execution Window and Session tags derived from a trade's open time, on the user's settings.
 *
 * design-direction.md §4: derived, not tagged by hand. The window's tag is its label (Ikram's:
 * `7 - 8am` … `3 - 4pm`, audit_rubric.md §4); the session's tag is its session's label in lower
 * case (`london`, `new york`). Clock shifts in mismatch weeks come from time/sessions.ts.
 *
 * An open time outside every execution window has no tag, so both return null.
 */

import type { ExecutionWindowSetting, SessionSetting, TradingSettings } from "../settings/types";
import { executionWindowAt } from "../time/sessions";

type Clocked = Pick<TradingSettings, "timeZone" | "anchorZone" | "sessions" | "executionWindows">;

/** Execution Window tag for the open time, or null outside every window. */
export function deriveWindow(openTime: Date, settings: Clocked): string | null {
  return executionWindowAt(openTime, settings)?.label ?? null;
}

/** The session a window belongs to. */
export function windowSession(window: ExecutionWindowSetting, sessions: readonly SessionSetting[]): SessionSetting | null {
  return sessions.find((s) => s.id === window.sessionId) ?? null;
}

/** Session tag for the open time (its window's session, in lower case), or null outside every window. */
export function deriveSession(openTime: Date, settings: Clocked): string | null {
  const window = executionWindowAt(openTime, settings);
  if (!window) return null;
  return windowSession(window, settings.sessions)?.label.toLowerCase() ?? null;
}
