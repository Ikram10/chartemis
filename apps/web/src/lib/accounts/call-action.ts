import { unstable_rethrow } from "next/navigation";
import type { ActionFailure, ActionResult } from "./actions";

/**
 * Runs a Server Action from a form. A dropped connection rejects the call, which would otherwise
 * replace the form with the error page and lose what was typed. Next's own redirects still pass.
 */
export async function callAction<T extends ActionResult | { readonly ok: true; readonly id: string }>(run: () => Promise<T | ActionFailure>): Promise<T | ActionFailure> {
  try {
    return await run();
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "That didn't save. Check your connection and try again." };
  }
}
