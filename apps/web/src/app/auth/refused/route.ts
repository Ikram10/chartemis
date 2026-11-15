import { NextResponse, type NextRequest } from "next/server";
import { NOT_ALLOWED_PATH } from "@/lib/auth/access";
import { createClient } from "@/lib/supabase/server";

/** Ends the session of a signed-in account that is not on the allowlist. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL(NOT_ALLOWED_PATH, request.url));
}
