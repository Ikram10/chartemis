"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth/user";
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
