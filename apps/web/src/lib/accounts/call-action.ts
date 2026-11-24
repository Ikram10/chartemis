import { unstable_rethrow } from "next/navigation";
import type { ActionResult } from "./actions";

/**
 * Runs a Server Action from a form. A dropped connection rejects the call, which would otherwise
 * replace the form with the error page and lose what was typed. Next's own redirects still pass.
 */
export async function callAction(run: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await run();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "That didn't save. Check your connection and try again." };
  }
}
