import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { decideAccess } from "@/lib/auth/access";
import { supabaseEnv } from "@/lib/supabase/env";

/**
 * Refreshes the Supabase session and turns signed-out visitors away early.
 * This is an optimistic check only: the allowlist is enforced by the database
 * (migration 0001) and re-checked on the server by requireUser().
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = supabaseEnv();

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {})) response.headers.set(name, value);
      },
    },
  });

  // getClaims() verifies the token; never trust getSession() on the server.
  const { data } = await supabase.auth.getClaims();
  const decision = decideAccess({ pathname: request.nextUrl.pathname, signedIn: Boolean(data?.claims?.sub) });

  if (decision.action === "allow") return response;

  // Carry any refreshed session cookies onto the redirect.
  const redirect = NextResponse.redirect(new URL(decision.to, request.url));
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
