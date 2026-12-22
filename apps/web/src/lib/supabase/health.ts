import { connection } from "next/server";
import { supabaseEnv } from "./env";

export type DatabaseState = "awake" | "asleep" | "unreachable";

/** Supabase answers 540 for a paused project (its "Project paused" status). */
const PAUSED = 540;

export async function databaseState(): Promise<DatabaseState> {
  await connection();
  const { url, key } = supabaseEnv();
  try {
    const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(8000) });
    return res.status === PAUSED ? "asleep" : res.status >= 500 ? "unreachable" : "awake";
  } catch {
    return "unreachable";
  }
}
