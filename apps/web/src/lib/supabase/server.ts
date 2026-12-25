import "server-only";
import { createServerClient } from "@supabase/ssr";
import { connection } from "next/server";
import { cookies } from "next/headers";
import type { Database } from "./database.types";
import { supabaseEnv } from "./env";

/** Every request reaches the database: Next never repeats an earlier answer to a fetch that carries a signal. */
const freshFetch: typeof fetch = (input, init) => fetch(input, { ...init, signal: init?.signal ?? new AbortController().signal });

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * `fresh` is for reading again after a write in the same render (a page that adds its defaults on
 * first use): without it, Next answers the same GET from the first reply, still empty.
 */
export async function createClient({ fresh = false }: { fresh?: boolean } = {}) {
  // Supabase reads the session clock during initialization, including on shell prefetches.
  await connection();
  const cookieStore = await cookies();
  const { url, key } = supabaseEnv();

  return createServerClient<Database>(url, key, {
    ...(fresh && { global: { fetch: freshFetch } }),
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options);
        } catch {
          // Server Components cannot write cookies. The proxy refreshes the session instead.
        }
      },
    },
  });
}
