import { databaseState } from "@/lib/supabase/health";

/** Whether the database is awake, for the sign-in screen: the browser can't read Supabase's own answer. */
export async function GET() {
  return Response.json({ state: await databaseState() }, { headers: { "Cache-Control": "no-store" } });
}
