import "server-only";

export const GENERIC = "That didn't save. Check your connection and try again.";
export const UNREADABLE = "That change couldn't be read. Reload the page and try again.";

export type Refusal = { readonly ok: false; readonly conflict: boolean; readonly message: string };

/**
 * A database refusal in plain words, for the server actions that call our own functions (0015,
 * 0016). Those raise 23514 with messages we wrote, so those pass through; a table check's own
 * message (it names a constraint) and anything else become a generic message. No other detail
 * reaches the browser.
 */
export function refused(error: { code?: string; message?: string }): Refusal {
  const m = (error.message ?? "").trim();
  if (error.code === "40001") return { ok: false, conflict: true, message: "This was changed in another tab or window. Reload to see the latest." };
  // A refusal won't save as it is, so like a conflict it stops the queue until the page is reloaded.
  if (error.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m))
    return { ok: false, conflict: true, message: `${m.endsWith(".") ? m : `${m}.`} Reload to see what's saved.` };
  if (error.code === "23514" || error.code === "22023" || error.code === "22P02")
    return { ok: false, conflict: true, message: "That change was refused. Reload to see what's saved." };
  if (error.code === "23505") return { ok: false, conflict: true, message: "That name is already taken here. Reload to see what's saved." };
  if (error.code === "28000") return { ok: false, conflict: false, message: "Your session has ended. Sign in again, then try once more." };
  if (error.code === "P0002") return { ok: false, conflict: true, message: "This was removed in another tab or window. Reload the page." };
  return { ok: false, conflict: false, message: GENERIC };
}

