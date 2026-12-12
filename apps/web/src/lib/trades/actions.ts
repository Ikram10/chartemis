"use server";

/**
 * The trade writes (Phase 4B). Each action takes unknown input from the browser, checks the user,
 * rebuilds the form field by field, works the trade out again through core (`deriveTradeForm`,
 * `tradePayload`, `tradeProblems`) on the user's own accounts, instruments, models and settings, and
 * calls one 0018 function. A refusal comes back in plain words.
 */
import { checkExcursionFills, NOTIONAL_BALANCE, pipValueCurrency, tradePayload, tradeProblems, type TradeFx } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { deriveTradeForm, entryFormOf, sessionFor } from "@/components/entry/entry-context";
import type { SaveTradeResult } from "@/components/entry/add-trade";
import { loadAccount } from "@/lib/accounts/data";
import { ecbFx } from "@/lib/fx/ecb";
import { requireUser } from "@/lib/auth/user";
import { sessionEvents } from "@/lib/backtest/workbench";
import { balanceBefore } from "@/lib/grading/equity";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { loadEntryContext } from "./data";
import { editableReason, NOT_EDITABLE_WORDS } from "./edit";
import { isUuid, parseTradeForm } from "./input";

/** Save a new typed trade. `id` is made once per form in the browser, so a retry saves it once. */
export async function saveTrade(form: unknown, id: unknown): Promise<SaveTradeResult> {
  await requireUser("/add-trade");
  return writeTrade(form, id, null);
}

/**
 * Save changes to a live trade you typed (roadmap P0-1, 9 Dec 2026), on the rev the form opened on, so
 * an edit made elsewhere since is a conflict, never overwritten. The trade stays in its account and
 * keeps its type (taken or missed); an imported or backtest trade is refused (its fills come from its
 * file or session). A stored MAE / MFE must still fit the new fills (Q6, Q129), since save_trade
 * leaves it as it is.
 */
export async function updateTrade(form: unknown, id: unknown, rev: unknown): Promise<SaveTradeResult> {
  // The sign-in check first, on a fixed path (the id isn't read until it is checked).
  await requireUser("/trades");
  if (!isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const t = await supabase.from("trades").select("account_id, source, backtest_session_id, trade_type, archived_at, mae, mfe").eq("id", id).maybeSingle();
  if (t.error) return { ok: false, message: "The trade couldn't be read just now. Try again." };
  if (!t.data || t.data.archived_at) return { ok: false, message: "This trade is no longer available. Reload the page." };
  const reason = editableReason(t.data);
  if (reason) return { ok: false, message: NOT_EDITABLE_WORDS[reason] };
  const tradeType = t.data.trade_type === "missed" ? "missed" : "live";
  const excursion = t.data.mae !== null && t.data.mfe !== null ? { mae: Number(t.data.mae), mfe: Number(t.data.mfe) } : null;
  return writeTrade(form, id, { rev, accountId: t.data.account_id, tradeType, excursion, path: `/trades/${id}/edit` });
}

interface ExistingTrade {
  readonly rev: number;
  readonly accountId: string;
  readonly tradeType: "live" | "missed";
  /** The stored MAE / MFE, checked against the new fills. */
  readonly excursion: { readonly mae: number; readonly mfe: number } | null;
  /** Where a sign-out returns to. */
  readonly path: string;
}

async function writeTrade(form: unknown, id: unknown, existing: ExistingTrade | null): Promise<SaveTradeResult> {
  const parsed = parseTradeForm(form);
  if (!parsed || !isUuid(id) || !parsed.accountId || !parsed.pair) return { ok: false, message: UNREADABLE };
  // An edit stays in its account (save_trade refuses a move) and never joins a session.
  if (existing && (parsed.accountId !== existing.accountId || parsed.backtestSessionId)) return { ok: false, message: "A trade stays in its account. Remove it and add it again to move it." };
  // A taken trade stays taken and a missed one missed: remove it and add it again to change that.
  if (existing && (parsed.missed ? "missed" : "live") !== existing.tradeType) {
    return { ok: false, message: existing.tradeType === "missed" ? "A missed trade stays missed. Remove it and add the trade you took." : "A taken trade can't become a missed one. Remove it and add it again as missed." };
  }
  const ctx = await loadEntryContext(existing?.path ?? "/add-trade");
  if (!ctx.hasSettings) return { ok: false, message: "Set your time zone and sessions first (Settings → Sessions & windows), so your times are read right." };
  // The form may name only what the user has: their active accounts, instruments and models.
  if (!ctx.accounts.some((a) => a.id === parsed.accountId) || !ctx.instruments.some((i) => i.id === parsed.pair) || (parsed.model !== null && !ctx.models.some((m) => m.id === parsed.model))) {
    return { ok: false, message: "That account, pair or model is no longer available. Reload the page." };
  }
  // Q181 and guardrail 6: a backtest account's trade belongs to one of its open sessions and takes
  // that session's model; a live account's trade never has one. 0027 checks the same.
  const account = ctx.accounts.find((a) => a.id === parsed.accountId)!;
  const session = account.backtest ? sessionFor(parsed, ctx) : null;
  if (existing && account.backtest) return { ok: false, message: "A backtest trade is changed from its session." };
  if (account.backtest && !session) return { ok: false, message: "Choose a backtest session for this trade." };
  if (!account.backtest && parsed.backtestSessionId) return { ok: false, message: "Only a backtest account's trades belong to a session." };
  if (session && parsed.model !== session.modelId) return { ok: false, message: "A session's trades use its model." };
  let derived = deriveTradeForm(parsed, ctx);
  // Q115 (reopened, 0039): a live trade on an instrument valued in another currency converts at the
  // ECB reference rate of the last day before it opened, worked out here and stored on the trade.
  // The form's preview used the latest rate. With no rate (the ECB unreachable, or a currency it
  // doesn't publish) a typed trade can't be priced, so Save says why and nothing is written.
  let fx: TradeFx | null = null;
  const instrument = ctx.instruments.find((i) => i.id === parsed.pair);
  const from = instrument ? pipValueCurrency(instrument) : null;
  if (!parsed.missed && !account.backtest && from && from !== account.currency.toUpperCase() && derived.openedAt) {
    fx = await ecbFx(from, account.currency, derived.openedAt);
    if (!fx) return { ok: false, message: `The ECB's ${from} to ${account.currency.toUpperCase()} rate for this trade couldn't be read just now. Try again in a moment.` };
    derived = deriveTradeForm(parsed, ctx, fx ? { [fx.from]: fx.rate } : {});
  }
  if (derived.missing.length) return { ok: false, message: `Still needed: ${derived.missing.join(" · ")}.` };
  const supabase = await createClient();
  // Q190: a session trade stores the session's running balance before it opened (as quick entry
  // does; the notional 10,000 at or below 0), so grading checks its risk on that (Q183).
  let sizedBalance: number | null = null;
  if (session && derived.openedAt) {
    const [full, events] = await Promise.all([loadAccount(parsed.accountId), sessionEvents(supabase, session.id)]);
    if (!full || !events) return { ok: false, message: "The session's balance couldn't be read just now. Try again." };
    const b = balanceBefore(full.baseBalance, events, derived.openedAt.getTime());
    sizedBalance = b >= 0.01 ? b : NOTIONAL_BALANCE;
  }
  const payload = tradePayload({
    id,
    accountId: parsed.accountId,
    instrumentId: parsed.pair,
    modelId: parsed.model,
    discretionary: parsed.discretionary ?? false,
    tradeType: existing?.tradeType ?? "live",
    form: entryFormOf(parsed, ctx),
    derived,
    timeZone: ctx.settings.timeZone,
    backtestSessionId: session?.id ?? null,
    // The rates it was worked out on (0031 refuses them if the session's changed since).
    fxRates: session?.rates ?? {},
    sizedBalance,
    fx,
  });
  const problem = tradeProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  if (existing?.excursion && payload.legs.length) {
    const opening = payload.direction === "long" ? "buy" : "sell";
    const entries = payload.legs.filter((l) => l.side === opening).map((l) => l.price);
    const exits = payload.legs.filter((l) => l.side !== opening).map((l) => l.price);
    if (entries.length && exits.length && !checkExcursionFills({ direction: payload.direction, entries, exits, ...existing.excursion }).ok) {
      return { ok: false, message: "Your MAE and MFE no longer reach every fill. Clear them on the trade page first, or check the fills." };
    }
  }
  const { data, error } = await supabase.rpc("save_trade", { p_trade: payload as unknown as Json, p_rev: existing?.rev ?? 0 });
  if (error || typeof data !== "number") {
    const r = refused(error ?? {});
    return { ok: false, message: existing && error?.code === "40001" ? "This trade changed since you opened it. Reload the page to edit the latest version." : r.message };
  }
  if (existing) {
    // An edit changes figures on every screen that reads trades.
    revalidatePath("/", "layout");
    return { ok: true, href: `/trades/${id}` };
  }
  revalidatePath("/trades");
  revalidatePath("/");
  if (session) {
    revalidatePath("/backtest", "layout");
    return { ok: true, href: `/backtest/${session.id}` };
  }
  return { ok: true, href: "/trades" };
}

export type RemoveTradeResult = { readonly ok: true; readonly rev: number } | { readonly ok: false; readonly message: string };

/**
 * Remove a live trade, or bring it back (roadmap P0-1): the trade is archived, as a session's Remove
 * does (Q192), so it leaves every figure and stays restorable. `rev` is the one on the page the person
 * confirmed on. A backtest trade is removed from its session's list instead.
 */
export async function setTradeRemoved(id: unknown, removed: unknown, rev: unknown): Promise<RemoveTradeResult> {
  // The sign-in check first, on a fixed path (the id isn't read until it is checked).
  await requireUser("/trades");
  if (!isUuid(id) || typeof removed !== "boolean" || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const t = await supabase.from("trades").select("backtest_session_id, trade_type").eq("id", id).maybeSingle();
  if (t.error) return { ok: false, message: "The trade couldn't be read just now. Try again." };
  if (!t.data) return { ok: false, message: "This trade is no longer available. Reload the page." };
  if (t.data.backtest_session_id) return { ok: false, message: "A backtest trade is removed from its session's list." };
  if (t.data.trade_type === "sample") return { ok: false, message: NOT_EDITABLE_WORDS.sample };
  const res = await supabase.rpc("set_trade_archived", { p_id: id, p_archived: removed, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    return { ok: false, message: res.error?.code === "40001" ? "This trade changed since you opened it. Reload the page and try again." : refused(res.error ?? {}).message };
  }
  // The trade leaves (or rejoins) every figure: Trades, the Dashboard, Reports, Progress, Grade.
  revalidatePath("/", "layout");
  return { ok: true, rev: res.data };
}

export type SaveExcursionResult = { readonly ok: true; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

const price = (v: unknown): number | null | undefined => (v === null ? null : typeof v === "number" && Number.isFinite(v) && v > 0 && v < 1e9 ? v : undefined /* 0020 refuses 1e9 and above too */);

/**
 * Set or clear a trade's MAE and MFE (0020). The input is rebuilt here; the trade and its fills are
 * read again, and Q6 on every fill (Q128, Q129) is checked with core before 0020 checks it too.
 */
export async function saveExcursion(id: unknown, rev: unknown, value: unknown): Promise<SaveExcursionResult> {
  // The sign-in check first, on a fixed path (the id isn't read until it is checked).
  await requireUser("/trades");
  if (!isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const v = value === null ? null : value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  const mae = v === null ? null : price(v?.mae);
  const mfe = v === null ? null : price(v?.mfe);
  if (v === undefined || mae === undefined || mfe === undefined || (mae === null) !== (mfe === null)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  if (mae !== null && mfe !== null) {
    const [t, legs] = await Promise.all([
      supabase.from("trades").select("direction, trade_type, archived_at").eq("id", id).maybeSingle(),
      supabase.from("trade_legs").select("side, price").eq("trade_id", id).limit(1000),
    ]);
    if (t.error || legs.error) return { ok: false, message: "Your trade couldn't be read just now. Try again." };
    if (!t.data) return { ok: false, message: "This trade was removed in another tab or window. Reload the page." };
    // The same words 0020 would use, before the fill check could say something less clear.
    if (t.data.archived_at) return { ok: false, message: "This trade is archived. Restore it to change it." };
    if (t.data.trade_type === "missed") return { ok: false, message: "A missed trade has no MAE or MFE." };
    const direction = t.data.direction === "short" ? "short" : "long";
    const opening = direction === "long" ? "buy" : "sell";
    const entries = (legs.data ?? []).filter((l) => l.side === opening).map((l) => l.price);
    const exits = (legs.data ?? []).filter((l) => l.side !== opening).map((l) => l.price);
    if (!entries.length || !exits.length) return { ok: false, message: "This trade has no fills to check MAE and MFE against." };
    if (!checkExcursionFills({ direction, entries, exits, mae, mfe }).ok) return { ok: false, message: "MAE and MFE must reach every fill. Check them against the fills." };
  }
  // 0020 takes null for a clear; the generated types don't say a numeric argument may be null.
  const { data, error } = await supabase.rpc("set_trade_excursion", { p_id: id, p_mae: mae as number, p_mfe: mfe as number, p_rev: rev });
  if (error || typeof data !== "number") {
    const r = refused(error ?? {});
    // Only a stale rev needs a reload; a refusal in words can be fixed in the form.
    return { ok: false, message: r.message, conflict: error?.code === "40001" || error?.code === "P0002" };
  }
  revalidatePath(`/trades/${id}`);
  return { ok: true, rev: data };
}
