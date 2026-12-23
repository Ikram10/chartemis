/**
 * Who hears Back and Forward before the router does. Browsers run a window's popstate listeners in the order
 * they were added, so `instrumentation-client.ts` adds one before Next's; a page with unsaved changes sets
 * `ask`, which can stop the event (Codex, #271).
 */
export const historyGuard: { ask: ((e: PopStateEvent) => void) | null } = { ask: null };
