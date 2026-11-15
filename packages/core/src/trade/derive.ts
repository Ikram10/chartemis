/**
 * Execution Window and Session tags derived from a trade's open time.
 *
 * design-direction.md §4: derived, not tagged by hand — hourly labels from audit_rubric.md §4
 * (`7 - 8am` … `3 - 4pm`), shifted one hour earlier in DST-mismatch weeks, and `london` /
 * `new york`. The DST handling lives in time/sessions.ts.
 *
 * An open time outside every execution window has no tag in the taxonomy, so both return null.
 */

import { executionWindowAt, type ExecutionWindowTag } from "../time/sessions";

export type SessionTag = "london" | "new york";

/** Execution Window tag for the open time, or null outside every window. */
export function deriveWindow(openTime: Date): ExecutionWindowTag | null {
  return executionWindowAt(openTime)?.tag ?? null;
}

/** Session tag for the open time, or null outside every window. */
export function deriveSession(openTime: Date): SessionTag | null {
  const window = executionWindowAt(openTime);
  if (!window) return null;
  return window.session === "london" ? "london" : "new york";
}
