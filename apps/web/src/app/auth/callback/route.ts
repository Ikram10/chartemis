import { NextResponse, type NextRequest } from "next/server";
import { decideAccess, NOT_ALLOWED_PATH, safeNextPath } from "@/lib/auth/access";
import { checkAllowlist } from "@/lib/auth/allowlist";
import { createClient } from "@/lib/supabase/server";

/** Google OAuth return: exchange the code for a session, then check the allowlist. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  const code = searchParams.get("code");
  if (!code) {
    // The database refuses sign-ups that are not on the allowlist; Supabase then returns here
    // with an error instead of a code.
    return to(searchParams.has("error") ? NOT_ALLOWED_PATH : "/sign-in?error=sign-in-failed");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return to("/sign-in?error=sign-in-failed");

  // Compared as mailboxes: lower case, googlemail.com = gmail.com (see lib/auth/email.ts).
  let allowlisted: boolean;
  try {
    allowlisted = await checkAllowlist(supabase, data.user?.email);
  } catch {
    // The lookup failed: do not keep a session we could not verify.
    await supabase.auth.signOut();
    return to("/sign-in?error=sign-in-failed");
  }
  const decision = decideAccess({ pathname: "/auth/callback", signedIn: true, allowlisted });
  if (decision.action === "sign-out") {
    await supabase.auth.signOut();
    return to(decision.to);
  }

  return to(safeNextPath(searchParams.get("next")));
}
