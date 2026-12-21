import { checkAllowlist } from "@/lib/auth/allowlist";
import { createClient } from "@/lib/supabase/server";

/** Recovery needs a live session, including when a previously issued token has not expired yet. */
export async function GET() {
  const headers = { "Cache-Control": "private, no-store" };
  const client = await createClient();
  const { data: { user }, error } = await client.auth.getUser();
  if (error || !user) return new Response(null, { status: 401, headers });
  if (!(await checkAllowlist(client, user.email))) return new Response(null, { status: 403, headers });
  return Response.json({ id: user.id }, { headers });
}
