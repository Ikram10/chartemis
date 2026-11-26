import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { decideAccess } from "./access";
import { checkAllowlist } from "./allowlist";

export interface CurrentUser {
  readonly id: string;
  readonly email: string;
}

/**
 * The signed-in, allowlisted user. Redirects otherwise.
 * Reads the request, so call it inside a <Suspense> boundary.
 */
/** The session and the allowlist, looked up once per request (React `cache`). */
const sessionAccess = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const email = typeof claims?.email === "string" ? claims.email : null;
  const signedIn = Boolean(claims?.sub && email);
  const allowlisted = signedIn ? await checkAllowlist(supabase, email) : undefined;
  return { claims, email, signedIn, allowlisted };
});

export async function requireUser(pathname: string): Promise<CurrentUser> {
  const { claims, email, signedIn, allowlisted } = await sessionAccess();

  const decision = decideAccess({ pathname, signedIn, allowlisted });
  if (decision.action === "redirect") redirect(decision.to);
  // Cookies cannot be cleared while rendering, so a route handler ends the session.
  if (decision.action === "sign-out") redirect("/auth/refused");

  return { id: claims!.sub as string, email: email! };
}

/**
 * For a write made while loading (a first-visit seed): refuses unless the session is signed in
 * and allowlisted. `loadForUser`'s redirect still wins, because its check resolves first.
 */
export async function assertAllowedUser(): Promise<void> {
  const { signedIn, allowlisted } = await sessionAccess();
  if (!signedIn || !allowlisted) throw new Error("Not allowed");
}

/**
 * Starts loading data while the user is checked, then returns it only once the check passes.
 * A redirect from the check always wins over a load that failed because the session ended.
 */
export async function loadForUser<T>(pathname: string, load: () => Promise<T>): Promise<{ user: CurrentUser; data: T }> {
  const loading = load();
  loading.catch(() => {});
  const user = await requireUser(pathname);
  return { user, data: await loading };
}
