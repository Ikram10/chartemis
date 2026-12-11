"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth/user";
import { isSetupKey, setupPayloadFor } from "@/lib/models/templates";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { GETTING_STARTED_COOKIE } from "./steps";

/** Hides Getting started on the Dashboard for this user in this browser. Nothing is written to the database. */
export async function dismissGettingStarted(): Promise<{ readonly ok: true }> {
  const user = await requireUser("/");
  (await cookies()).set(GETTING_STARTED_COOKIE, user.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/");
  return { ok: true };
}

/**
 * Applies a starter setup from Getting started (P1-7 / Challenge C7) through the existing 0030
 * `apply_setup` RPC. Tolerates `models: []` (where `apply_setup` returns `null` for `first_slug`),
 * so market-neutral presets like `us-indices-futures` require no DB migration.
 */
export async function applyOnboardingSetup(key: unknown): Promise<{ readonly ok: true; readonly nextHref: Route } | { readonly ok: false; readonly message: string }> {
  await requireUser("/");
  if (!isSetupKey(key)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_setup", { p_payload: setupPayloadFor(key) as unknown as Json });
  if (error) return { ok: false, message: refused(error).message };
  revalidatePath("/", "layout");
  return { ok: true, nextHref: (data ? `/models/${data}/rules` : "/") as Route };
}
