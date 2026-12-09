"use server";

/**
 * Backtest session writes (Phase 6B, 0027). Each action checks the user, rebuilds the form field by
 * field, checks it with core `sessionProblems` on the user's own backtest accounts and models, and
 * calls one 0027 function. A refusal comes back in plain words.
 */
import { deriveEntry, isValidTimeZone, parseWallTime, quickEntryForm, quickExcursionCheck, sessionProblems, tradePayload, tradeProblems, type ExitReason, type QuickEntryProblem, type QuickEntryRow } from "@chartemis/core";
import { revalidatePath } from "next/cache";
import { loadAccount, loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { toSavePayload } from "@/lib/accounts/mapping";
import { emptyAccount, validateAccount } from "@/lib/accounts/model";
import { requireUser } from "@/lib/auth/user";
import { balanceBefore } from "@/lib/grading/equity";
import { loadTradingSettings } from "@/lib/settings/data";
import type { Json } from "@/lib/supabase/database.types";
import { refused, UNREADABLE } from "@/lib/supabase/refused";
import { createClient } from "@/lib/supabase/server";
import { isUuid, parseSessionForm, sessionPayloadOf } from "./input";
import { parseQuickRow } from "./quick-input";
import { AUTO_ACCOUNT_BALANCE, autoAccountFor } from "./auto-account";
import { noRateText } from "./quick-words";
import { ratesOf } from "./rates";
import { sessionEvents } from "./workbench";

/** The embedded `account_types` row (one, or a one-row list) is a backtest type. */
const isBacktestRow = (v: unknown): boolean => {
  const row = Array.isArray(v) ? v[0] : v;
  return !!row && typeof row === "object" && (row as { is_backtest?: unknown }).is_backtest === true;
};

export type SessionResult = { readonly ok: true; readonly id: string; readonly rev: number } | { readonly ok: false; readonly message: string; readonly conflict?: boolean };

type Client = Awaited<ReturnType<typeof createClient>>;
const NO_ACCOUNT = "Your backtest account couldn't be set up just now. Try again.";

/** Your oldest active backtest account, if any (RLS: yours only). */
async function activeBacktestAccount(supabase: Client): Promise<{ id: string } | { error: true } | null> {
  const res = await supabase.from("accounts").select("id, account_types!inner(is_backtest)").eq("status", "active").eq("account_types.is_backtest", true).order("created_at").limit(1);
  if (res.error) return { error: true };
  return res.data[0] ? { id: res.data[0].id } : null;
}

/**
 * Q195 (Ikram, 3 Dec 2026): with no active backtest account, New session makes "Backtest" (100,000 in
 * your usual currency, starting on the session's studied-on day, so no time zone is guessed; no firm rules), through the same `save_account`
 * as Add account. It reads again first, so a retry, or a second tab, reuses the account already made;
 * a name taken in between is read again too, never a second account.
 */
async function ensureBacktestAccount(supabase: Client, userId: string, startDate: string, check: (currency: string) => string | null): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const found = await activeBacktestAccount(supabase);
  if (found && "error" in found) return { ok: false, message: NO_ACCOUNT };
  if (found) return { ok: true, id: found.id };
  const [types, accounts] = await Promise.all([loadAccountTypes(), loadAccounts()]);
  const backtestType = types.find((t) => t.isBacktest && t.category === "backtest") ?? types.find((t) => t.isBacktest);
  if (!backtestType) return { ok: false, message: "You have no backtest account type. Add one in Settings → Accounts." };
  const auto = autoAccountFor(accounts, types);
  // The form's checks that need the account's currency (a rate on it), before anything is made.
  const bad = check(auto.currency);
  if (bad) return { ok: false, message: bad };
  const form = { ...emptyAccount(userId, backtestType.id), name: auto.name, currency: auto.currency, initialBalance: AUTO_ACCOUNT_BALANCE, baseBalance: AUTO_ACCOUNT_BALANCE, startDate };
  if (validateAccount(form).some((i) => i.level === "error")) return { ok: false, message: NO_ACCOUNT };
  const { account, rules } = toSavePayload(form);
  const res = await supabase.rpc("save_account", { p_account: account, p_rules: rules });
  if (!res.error && typeof res.data === "string") {
    revalidatePath("/settings", "layout");
    revalidatePath("/");
    return { ok: true, id: res.data };
  }
  if (res.error?.code !== "23505") {
    console.error("Backtest account not made", res.error?.code ?? "no id");
    return { ok: false, message: NO_ACCOUNT };
  }
  // Another tab made it first (the name is taken now): use that one.
  const again = await activeBacktestAccount(supabase);
  return again && !("error" in again) ? { ok: true, id: again.id } : { ok: false, message: NO_ACCOUNT };
}

/**
 * Save a new session (rev 0, with an id made once per form) or change one at its rev. `auto` (a new
 * session only, Q195): the account is yours to make, so it is found or made here first.
 */
export async function saveSession(form: unknown, id: unknown, rev: unknown, auto?: unknown): Promise<SessionResult> {
  const user = await requireUser("/backtest");
  let parsed = parseSessionForm(form);
  if (!parsed || !isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 0 || (auto !== undefined && typeof auto !== "boolean")) return { ok: false, message: UNREADABLE };
  if (auto === true && rev !== 0) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  if (auto === true) {
    // Check the rest of the form before making an account, so a typo never leaves one behind.
    const rest = sessionProblems(sessionPayloadOf({ ...parsed, accountId: "00000000-0000-4000-8000-000000000000" }))[0];
    if (rest) return { ok: false, message: rest };
    // And the model, so a stale or archived one never leaves an account behind either.
    const model = await supabase.from("models").select("id").eq("id", parsed.modelId).is("archived_at", null).maybeSingle();
    if (model.error) return { ok: false, message: "Your models couldn't be read just now. Try again." };
    if (!model.data) return { ok: false, message: "That model is no longer available. Reload the page." };
    const form = parsed;
    const made = await ensureBacktestAccount(supabase, user.id, parsed.studiedOn, (currency) => sessionProblems(sessionPayloadOf({ ...form, accountId: "00000000-0000-4000-8000-000000000000" }), currency)[0] ?? null);
    if (!made.ok) return made;
    parsed = { ...parsed, accountId: made.id };
  }
  // V1.2 P0-4, PR 2: the form names its rates (0030 refuses a change once the session has trades).
  const payload = sessionPayloadOf(parsed);
  const problem = sessionProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  // Light checks for a plain message: the account is one of yours on a backtest type, the model is
  // yours (RLS). 0027 checks both again.
  const [account, model] = await Promise.all([
    supabase.from("accounts").select("id, currency, account_types(is_backtest)").eq("id", payload.account_id).maybeSingle(),
    supabase.from("models").select("id").eq("id", payload.model_id).maybeSingle(),
  ]);
  if (account.error || model.error) return { ok: false, message: "Your accounts couldn't be read just now. Try again." };
  if (!account.data || !isBacktestRow(account.data.account_types)) return { ok: false, message: "Choose a backtest account." };
  if (!model.data) return { ok: false, message: "That model is no longer available. Reload the page." };
  // A rate keyed on the account's own currency (0031 refuses it too), in core's words.
  const own = sessionProblems(payload, account.data.currency)[0];
  if (own) return { ok: false, message: own };
  const res = await supabase.rpc("save_backtest_session", { p_id: id, p: payload as unknown as Json, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    const r = refused(res.error ?? {});
    // A retried create whose first try saved (the reply was lost): the session is there, so it saved.
    if (rev === 0 && r.conflict) {
      const again = await supabase.from("backtest_sessions").select("rev, name").eq("id", id).maybeSingle();
      if (again.data && again.data.name === payload.name) {
        revalidatePath("/backtest", "layout");
        return { ok: true, id, rev: again.data.rev };
      }
    }
    return { ok: false, message: r.message, conflict: r.conflict };
  }
  revalidatePath("/backtest", "layout");
  return { ok: true, id, rev: res.data };
}

/** Archive a session (read only, no new trades) or restore it. */
export async function setSessionArchived(id: unknown, archived: unknown, rev: unknown): Promise<SessionResult> {
  await requireUser("/backtest");
  if (!isUuid(id) || typeof archived !== "boolean" || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const res = await supabase.rpc("set_backtest_session_archived", { p_id: id, p_archived: archived, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    const r = refused(res.error ?? {});
    return { ok: false, message: r.message, conflict: r.conflict };
  }
  revalidatePath("/backtest", "layout");
  return { ok: true, id, rev: res.data };
}

export type QuickTradeResult = { readonly ok: true; readonly id: string; readonly rev: number; readonly note?: string } | { readonly ok: false; readonly message: string };

const QUICK_PROBLEM: Record<QuickEntryProblem, string> = {
  times: "The close is before the open.",
  prices: "Type the entry and exit prices.",
  stop: "The stop must sit on the loss side of entry.",
  "pip-value": "This pair's value currency has no rate into the account's. Add one to the session (Edit).",
  cost: "This session's cost per unit can't be read. Edit the session.",
  partials: "Each partial exit needs a % above 0, a price and a time between the open and the close, together under 100%, and each part at least one size step.",
};

/**
 * Save the workbench's row as a trade in the session (Phase 6B-ii). The row is rebuilt, then worked out
 * again here through core: sized on the session's running balance just before it opens (Q190; else a
 * notional 10,000, guardrail 1), which is stored with it so grading checks the same figure (Q183), costed from the session, on the session's model
 * (guardrail 6). `id` is made once per row in the browser, so a retry saves it once.
 */
export async function saveQuickTrade(sessionId: unknown, row: unknown, id: unknown): Promise<QuickTradeResult> {
  await requireUser("/backtest");
  const input = parseQuickRow(row);
  if (!input || !isUuid(sessionId) || !isUuid(id)) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  // A retry of a save that went through: the trade is already in this session, so say so. (Its size is
  // worked out again on each try, and a trade closed in between could change it, so save_trade's
  // same-payload check can't be relied on here.)
  const prior = await supabase.from("trades").select("rev, backtest_session_id, mae").eq("id", id).maybeSingle();
  if (prior.error) return { ok: false, message: "Your session couldn't be read just now. Try again." };
  if (prior.data) {
    if (prior.data.backtest_session_id !== sessionId) return { ok: false, message: "This row was already saved elsewhere. Reload the page." };
    // The trade went in but its MAE and MFE may not have: set them now, as the first try would have.
    if (input.row.excursion && prior.data.mae === null) return withExcursion(supabase, id, prior.data.rev, input.row);
    return { ok: true, id, rev: prior.data.rev };
  }

  const s = await supabase.from("backtest_sessions").select("id, account_id, model_id, risk_pct, commission_per_lot, fx_rates, chart_zone, archived_at").eq("id", sessionId).maybeSingle();
  if (s.error) return { ok: false, message: "Your session couldn't be read just now. Try again." };
  if (!s.data) return { ok: false, message: "This session is no longer available. Reload the page." };
  if (s.data.archived_at) return { ok: false, message: "This session is archived. Restore it to add trades." };
  const [account, saved] = await Promise.all([loadAccount(s.data.account_id), loadTradingSettings(`/backtest/${s.data.id}`)]);
  if (!account) return { ok: false, message: "This session's account is no longer available. Reload the page." };
  if (!saved.settings) return { ok: false, message: "Set your time zone and sessions first (Settings → Sessions & windows), so your times are read right." };
  const settings = saved.settings;
  const instrument = saved.instruments.find((i) => i.symbol === input.symbol && !i.archived);
  if (!instrument) return { ok: false, message: "That pair is no longer one of your instruments. Reload the page." };
  // The row's times are as the chart shows them (0032): the session's chart zone, else yours.
  const sessionZone = s.data.chart_zone && isValidTimeZone(s.data.chart_zone) ? s.data.chart_zone : null;
  // The times were typed against the zone this tab loaded; if the session's changed since, they'd be read wrong.
  if ((input.chartZone ?? null) !== sessionZone) return { ok: false, message: "The chart's time zone changed for this session. Reload the page." };
  const readZone = sessionZone ?? settings.timeZone;
  const opened = parseWallTime(input.row.openTime, readZone);
  if (!opened.ok) return { ok: false, message: "The open time doesn't exist in the chart's time zone (a clock change). Pick another minute." };
  // Q190: the session's own running balance (its trades closed before this one opened).
  const events = await sessionEvents(supabase, s.data.id);
  if (!events) return { ok: false, message: "The session's balance couldn't be read just now. Try again." };
  // One rates object for sizing, costs and R (V1.2 P0-4); 0031 checks it is still the session's.
  const rates = ratesOf(s.data.fx_rates);
  const q = quickEntryForm(
    input.row,
    { riskPct: s.data.risk_pct, commissionPerLot: s.data.commission_per_lot, rates },
    // The balance in cents, as it is stored (0034), so grading reads exactly the one it was sized on.
    { instrument, accountCurrency: account.currency, balance: Math.round(balanceBefore(account.baseBalance, events, opened.at.getTime()) * 100) / 100 },
  );
  if (!q.form) return { ok: false, message: q.problem === "pip-value" ? noRateText(instrument, account.currency) : QUICK_PROBLEM[q.problem ?? "prices"] };
  // Q6 on every fill (Q128: a typed MAE/MFE that breaks it is never saved), before the trade itself.
  const excursion = quickExcursionCheck(input.row);
  if (!excursion) return { ok: false, message: "MAE and MFE must be prices above zero." };
  if (!excursion.ok) return { ok: false, message: EXCURSION_PROBLEM };
  const derived = deriveEntry(q.form, { accountCurrency: account.currency, settings, rates, readZone });
  if (derived.missing.length) return { ok: false, message: `Still needed: ${derived.missing.join(" · ")}.` };
  const payload = tradePayload({
    id,
    accountId: account.id,
    instrumentId: instrument.id,
    modelId: s.data.model_id,
    discretionary: false,
    tradeType: "live",
    form: q.form,
    derived,
    timeZone: readZone,
    backtestSessionId: s.data.id,
    fxRates: rates,
    exitReason: honestReason(input.row, instrument.pipSize),
    // Q190 (0034): stored once, so grading checks the risk cap on the balance it was sized on (Q183).
    sizedBalance: q.sizing?.balanceUsed ?? null,
  });
  const problem = tradeProblems(payload)[0];
  if (problem) return { ok: false, message: problem };
  const res = await supabase.rpc("save_trade", { p_trade: payload as unknown as Json, p_rev: 0 });
  if (res.error || typeof res.data !== "number") return { ok: false, message: refused(res.error ?? {}).message };
  revalidatePath("/backtest", "layout");
  revalidatePath("/trades");
  return input.row.excursion ? withExcursion(supabase, id, res.data, input.row) : { ok: true, id, rev: res.data };
}

const EXCURSION_PROBLEM = "MAE and MFE must reach every fill: MAE at or beyond the entry and every exit on the loss side, MFE on the profit side.";

/**
 * The row's MAE and MFE onto the trade just saved (0020 `set_trade_excursion`, which checks Q6 again).
 * The trade stays saved if this fails; the result says so, and the values can be typed on its page.
 */
async function withExcursion(supabase: Awaited<ReturnType<typeof createClient>>, id: string, rev: number, row: QuickEntryRow): Promise<QuickTradeResult> {
  const x = row.excursion!;
  const res = await supabase.rpc("set_trade_excursion", { p_id: id, p_mae: x.mae, p_mfe: x.mfe, p_rev: rev });
  if (res.error || typeof res.data !== "number") {
    // The trade did save: our own refusal (23514) as written, else plain words; never "Reload" (server-code review).
    const m = (res.error?.message ?? "").trim();
    const why = res.error?.code === "23514" && m && m.length <= 200 && !/constraint|violates|relation/i.test(m) ? (m.endsWith(".") ? m : `${m}.`) : "They couldn't be saved just now.";
    return { ok: true, id, rev, note: `The trade is saved, but not its MAE and MFE: ${why} Add them on the trade's page.` };
  }
  return { ok: true, id, rev: res.data };
}

/** T, L or E names a price: kept only when the exit is that price (half a step), else the exit is "typed". */
function honestReason(row: QuickEntryRow, step: number): ExitReason | null {
  const r = row.exitReason ?? null;
  if (r === null || r === "manual") return r;
  const at = r === "target" ? row.target : r === "stop" ? row.stop : row.entry;
  // A target on the loss side is left out of the trade, so an exit "at target" can't be one.
  const lossSideTarget = r === "target" && at !== null && row.entry !== null && (row.direction === "long" ? at <= row.entry : at >= row.entry);
  return at !== null && row.exit !== null && !lossSideTarget && Math.abs(at - row.exit) <= step / 2 ? r : "manual";
}

/**
 * Undo the workbench's last save: the trade is archived (out of every figure), as Trades archives one.
 * Only a session's trade, and only while it is ungraded (a graded trade is archived from Trades).
 */
export async function undoQuickTrade(id: unknown, rev: unknown): Promise<QuickTradeResult> {
  await requireUser("/backtest");
  if (!isUuid(id) || typeof rev !== "number" || !Number.isInteger(rev) || rev < 1) return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const [t, graded] = await Promise.all([
    supabase.from("trades").select("backtest_session_id").eq("id", id).maybeSingle(),
    supabase.from("trade_reviews").select("trade_id", { count: "exact", head: true }).eq("trade_id", id),
  ]);
  if (t.error || graded.error) return { ok: false, message: "The trade couldn't be read just now. Try again." };
  if (!t.data?.backtest_session_id) return { ok: false, message: "This trade is no longer available. Reload the page." };
  if (graded.count) return { ok: false, message: "This trade has been graded since, so Undo is off." };
  const res = await supabase.rpc("set_trade_archived", { p_id: id, p_archived: true, p_rev: rev });
  if (res.error || typeof res.data !== "number") return { ok: false, message: refused(res.error ?? {}).message };
  revalidatePath("/backtest", "layout");
  revalidatePath("/trades");
  return { ok: true, id, rev: res.data };
}

/**
 * Remove a trade from its session, or bring it back (Q192, Ikram 8 Dec 2026): the trade is archived,
 * as Trades archives one, so it leaves every figure and the session's numbering; graded or not. Only a
 * session's trade, and never in an archived session (no edits there, 0027). Its current rev is read
 * here: the person confirmed the removal on the row they saw.
 */
export async function setSessionTradeRemoved(id: unknown, removed: unknown): Promise<QuickTradeResult> {
  await requireUser("/backtest");
  if (!isUuid(id) || typeof removed !== "boolean") return { ok: false, message: UNREADABLE };
  const supabase = await createClient();
  const t = await supabase.from("trades").select("backtest_session_id, rev").eq("id", id).maybeSingle();
  if (t.error) return { ok: false, message: "The trade couldn't be read just now. Try again." };
  if (!t.data?.backtest_session_id) return { ok: false, message: "This trade is no longer available. Reload the page." };
  const s = await supabase.from("backtest_sessions").select("archived_at").eq("id", t.data.backtest_session_id).maybeSingle();
  if (s.error || !s.data) return { ok: false, message: "The session couldn't be read just now. Try again." };
  if (s.data.archived_at) return { ok: false, message: "This session is archived. Restore it to change its trades." };
  const res = await supabase.rpc("set_trade_archived", { p_id: id, p_archived: removed, p_rev: t.data.rev });
  if (res.error || typeof res.data !== "number") return { ok: false, message: refused(res.error ?? {}).message };
  revalidatePath("/backtest", "layout");
  revalidatePath("/trades");
  return { ok: true, id, rev: res.data };
}
