import { NextResponse, type NextRequest } from "next/server";
import { HOME_PATH, NOT_ALLOWED_PATH } from "@/lib/auth/access";
import { checkAllowlist } from "@/lib/auth/allowlist";
import { createClient } from "@/lib/supabase/server";

/**
 * Ends the session of a signed-in account that is not on the allowlist. Anyone can link here, so it checks
 * again first: an account that is allowed stays signed in, and goes to the Dashboard (readiness plan 4.6).
 * Only an account that can be named, and that the allowlist refuses, is signed out (Codex, #270).
 */
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));
  const supabase = await createClient();
  try {
    const { data, error } = await supabase.auth.getClaims();
    const email = data?.claims?.email;
    // Not known, so nothing is ended: the page it came from asks again (and sends you to sign in with no session).
    if (error || typeof email !== "string") return to(HOME_PATH);
    if (await checkAllowlist(supabase, email)) return to(HOME_PATH);
  } catch {
    return to(HOME_PATH);
  }
  await supabase.auth.signOut();
  return to(NOT_ALLOWED_PATH);
}
