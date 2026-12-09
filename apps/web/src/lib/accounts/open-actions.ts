"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import type { ActionResult } from "./actions";
import { loadAccount, loadAccountTypes } from "./data";
import { isUuid } from "./mapping";
import { openAsks, openCookieName, openDay, parseOpenInput, type OpenCookie, type OpenInput } from "./open-equity";
import { isBacktestType } from "./selection";

const GONE: ActionResult = { ok: false, message: "That account no longer exists." };
const text = (v: unknown): string | undefined => (typeof v === "string" && v.length <= 40 ? v : undefined);

const refresh = () => {
  revalidatePath("/");
  revalidatePath("/today");
};

/**
 * Keeps the open P&L typed for an account in this browser until the firm's next daily reset (audit
 * P0-5). Nothing is written to the database. Only an active, non-backtest account of yours whose firm
 * limits are measured from equity takes one; the values are checked again here.
 */
export async function saveOpenPnl(accountId: unknown, input: unknown): Promise<ActionResult> {
  const user = await requireUser("/");
  if (!isUuid(accountId) || !input || typeof input !== "object") return GONE;
  const [account, types, saved] = await Promise.all([loadAccount(accountId), loadAccountTypes(), loadTradingSettings("/")]);
  if (!account) return GONE;
  if (account.status !== "active") return { ok: false, message: "An archived account has no trading day." };
  const type = types.find((t) => t.id === account.typeId);
  if (!type || isBacktestType(type)) return { ok: false, message: "Firm limits don't apply to a backtest account." };
  const asks = openAsks(account.rules);
  if (!asks.length) return { ok: false, message: "This account's limits are measured from the balance, so open P&L isn't needed." };
  const raw = input as Record<string, unknown>;
  const form: OpenInput = { pnl: text(raw.pnl) ?? "x", dayStartEquity: text(raw.dayStartEquity), highestEquityToday: text(raw.highestEquityToday), highestEquity: text(raw.highestEquity) };
  const parsed = parseOpenInput(form, asks);
  if (!parsed.ok) return { ok: false, field: parsed.field, message: parsed.message };
  const now = new Date();
  let day: ReturnType<typeof openDay>;
  try {
    day = openDay(account.rules, now, saved.settings?.timeZone ?? "UTC");
  } catch {
    return { ok: false, message: "This account's daily reset can't be read. Check it in Settings → Accounts." };
  }
  const value: OpenCookie = { user: user.id, day: day.key, at: now.toISOString(), ...parsed.value };
  (await cookies()).set(openCookieName(account.id), JSON.stringify(value), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: day.endsAt,
  });
  refresh();
  return { ok: true };
}

/** Forgets the open P&L typed for an account in this browser. */
export async function clearOpenPnl(accountId: unknown): Promise<ActionResult> {
  await requireUser("/");
  if (!isUuid(accountId)) return GONE;
  (await cookies()).delete(openCookieName(accountId));
  refresh();
  return { ok: true };
}
