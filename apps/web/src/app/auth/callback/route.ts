import { NextResponse, type NextRequest } from "next/server";
import { decideAccess, NOT_ALLOWED_PATH, safeNextPath } from "@/lib/auth/access";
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
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return to("/sign-in?error=sign-in-failed");

  const { data: row, error: allowlistError } = await supabase.from("allowlist").select("email").maybeSingle();
  const decision = decideAccess({
    pathname: "/auth/callback",
    signedIn: true,
    allowlisted: !allowlistError && row !== null,
  });
  if (decision.action === "sign-out") {
    await supabase.auth.signOut();
    return to(decision.to);
  }

  return to(safeNextPath(searchParams.get("next")));
}
