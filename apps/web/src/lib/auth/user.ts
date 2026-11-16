import "server-only";
import { redirect } from "next/navigation";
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
export async function requireUser(pathname: string): Promise<CurrentUser> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const email = typeof claims?.email === "string" ? claims.email : null;
  const signedIn = Boolean(claims?.sub && email);

  const allowlisted = signedIn ? await checkAllowlist(supabase, email) : undefined;

  const decision = decideAccess({ pathname, signedIn, allowlisted });
  if (decision.action === "redirect") redirect(decision.to);
  // Cookies cannot be cleared while rendering, so a route handler ends the session.
  if (decision.action === "sign-out") redirect("/auth/refused");

  return { id: claims!.sub as string, email: email! };
}
