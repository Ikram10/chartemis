import "server-only";
import { cookies } from "next/headers";
import { HIDE_RESULTS_COOKIE } from "./hidden-projection";

/** Resolve before rendering the queue, panel or session. Browser drafts never set this flag. */
export async function initialHideResults(): Promise<boolean> {
  return (await cookies()).get(HIDE_RESULTS_COOKIE)?.value === "1";
}
