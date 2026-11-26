/**
 * Between the account form and the database. Pure, so it is unit-tested. A Server Action is an
 * untrusted entry point, so `parseAccountInput` rebuilds the form from known fields and refuses
 * anything else; the owner always comes from the session.
 */

import type { DailyLossBasis, MaxLossTrailingBase } from "@chartemis/core";
import type { Database, Json } from "@/lib/supabase/database.types";
import { CURRENCIES, DAILY_LOSS_BASES, emptyAccount, NEW_ACCOUNT_ID, type AccountForm, type Currency, type DailyLossForm, type FirmLimitForm, type FirmRules, type MaxLossForm } from "./model";

type AccountRow = Database["public"]["Tables"]["accounts"]["Row"];
type RulesRow = Database["public"]["Tables"]["account_rules"]["Row"];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

const limitFrom = (pct: number | null, amount: number | null): FirmLimitForm | undefined => {
  if (pct !== null) return { mode: "pct", value: Number(pct) };
  if (amount !== null) return { mode: "amount", value: Number(amount) };
  return undefined;
};

/** The limit columns of an `account_rules` row: what a blueprint's `rules` jsonb holds (0017). */
export type RulesColumns = Partial<Omit<RulesRow, "account_id" | "user_id">>;

/** An `account_rules` row (or a blueprint's rules) as the form's firm rules. Postgres returns times as HH:MM:SS. */
export function rulesToFirm(raw: RulesColumns | null): FirmRules {
  const rules = raw ? ({ ...EMPTY_RULES, ...raw } as Omit<RulesRow, "account_id" | "user_id">) : null;
  const daily = rules ? limitFrom(rules.daily_loss_pct, rules.daily_loss_amount) : undefined;
  const max = rules ? limitFrom(rules.max_loss_pct, rules.max_loss_amount) : undefined;
  const firm: Record<string, unknown> = {};
  if (rules && daily) {
    firm.dailyLoss = {
      ...daily,
      basis: rules.daily_loss_basis as DailyLossBasis,
      resetTime: (rules.daily_reset_time ?? "00:00").slice(0, 5),
      resetZone: rules.daily_reset_tz ?? "UTC",
    } satisfies DailyLossForm;
  }
  if (rules && max) {
    firm.maxLoss = {
      ...max,
      kind: rules.max_loss_kind as MaxLossForm["kind"],
      ...(rules.max_loss_trailing_base ? { trailingBase: rules.max_loss_trailing_base as MaxLossTrailingBase } : {}),
    } satisfies MaxLossForm;
  }
  if (rules) {
    const profit = limitFrom(rules.profit_target_pct, rules.profit_target_amount);
    const weekly = limitFrom(rules.weekly_target_pct, rules.weekly_target_amount);
    const monthly = limitFrom(rules.monthly_target_pct, rules.monthly_target_amount);
    if (profit) firm.profitTarget = profit;
    if (weekly) firm.weeklyTarget = weekly;
    if (monthly) firm.monthlyTarget = monthly;
    if (rules.min_trading_days !== null) firm.minTradingDays = rules.min_trading_days;
    if (rules.payout_dates) firm.payoutDates = rules.payout_dates;
    if (rules.source) firm.source = rules.source;
  }
  return firm as FirmRules;
}

const EMPTY_RULES: Omit<RulesRow, "account_id" | "user_id"> = {
  daily_loss_pct: null,
  daily_loss_amount: null,
  daily_loss_basis: null,
  daily_reset_time: null,
  daily_reset_tz: null,
  max_loss_pct: null,
  max_loss_amount: null,
  max_loss_kind: null,
  max_loss_trailing_base: null,
  profit_target_pct: null,
  profit_target_amount: null,
  weekly_target_pct: null,
  weekly_target_amount: null,
  monthly_target_pct: null,
  monthly_target_amount: null,
  min_trading_days: null,
  payout_dates: null,
  source: null,
};

/** A saved account as the form shows it. */
export function rowToForm(row: AccountRow, rules: RulesRow | null): AccountForm {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    typeId: row.account_type_id,
    firm: row.firm,
    stage: row.stage,
    currency: row.currency as Currency,
    initialBalance: Number(row.initial_balance),
    baseBalance: Number(row.base_balance),
    startDate: row.start_date,
    status: row.status as AccountForm["status"],
    breakevenR: Number(row.breakeven_r),
    enforceNewsLockout: row.enforce_news_lockout,
    rules: rulesToFirm(rules),
  };
}

/** A blueprint's limits as 0017 stores them: the `account_rules` limit columns, never payout dates or a source. */
export function blueprintRulesColumns(rules: FirmRules): Json {
  // Older rows may hold 0 minimum days (0004 allows it): in a blueprint that is "no minimum".
  const { minTradingDays, ...rest } = rules;
  const kept: FirmRules = minTradingDays ? { ...rest, minTradingDays } : rest;
  const { payout_dates: _p, source: _s, ...limits } = toSavePayload({ ...emptyAccount("", ""), rules: kept }).rules as Record<string, Json>;
  void _p;
  void _s;
  return limits;
}

/** The `save_account` payload. Only the columns the form owns; never an id or an owner. */
export function toSavePayload(form: AccountForm): { readonly account: Json; readonly rules: Json } {
  const r = form.rules;
  const pct = (l?: FirmLimitForm) => (l?.mode === "pct" ? l.value : null);
  const amount = (l?: FirmLimitForm) => (l?.mode === "amount" ? l.value : null);
  return {
    account: {
      account_type_id: form.typeId,
      name: form.name.trim(),
      firm: form.firm.trim(),
      stage: form.stage.trim(),
      currency: form.currency,
      initial_balance: form.initialBalance,
      base_balance: form.baseBalance,
      start_date: form.startDate,
      breakeven_r: form.breakevenR,
      enforce_news_lockout: form.enforceNewsLockout,
    },
    rules: {
      daily_loss_pct: pct(r.dailyLoss),
      daily_loss_amount: amount(r.dailyLoss),
      daily_loss_basis: r.dailyLoss?.basis ?? null,
      daily_reset_time: r.dailyLoss?.resetTime ?? null,
      daily_reset_tz: r.dailyLoss?.resetZone ?? null,
      max_loss_pct: pct(r.maxLoss),
      max_loss_amount: amount(r.maxLoss),
      max_loss_kind: r.maxLoss?.kind ?? null,
      max_loss_trailing_base: r.maxLoss?.kind === "trailing" ? (r.maxLoss.trailingBase ?? null) : null,
      profit_target_pct: pct(r.profitTarget),
      profit_target_amount: amount(r.profitTarget),
      weekly_target_pct: pct(r.weeklyTarget),
      weekly_target_amount: amount(r.weeklyTarget),
      monthly_target_pct: pct(r.monthlyTarget),
      monthly_target_amount: amount(r.monthlyTarget),
      min_trading_days: r.minTradingDays ?? null,
      payout_dates: r.payoutDates?.trim() || null,
      source: r.source?.trim() || null,
    },
  };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const parseLimit = (v: unknown): FirmLimitForm | null => {
  if (!isObject(v) || (v.mode !== "pct" && v.mode !== "amount") || !num(v.value)) return null;
  return { mode: v.mode, value: v.value };
};

/** Rebuilds firm rules from known fields. Returns null on anything malformed. */
function parseRules(v: unknown): FirmRules | null {
  if (!isObject(v)) return null;
  const out: Record<string, unknown> = {};
  if (v.dailyLoss !== undefined) {
    const limit = parseLimit(v.dailyLoss);
    const d = v.dailyLoss as Record<string, unknown>;
    if (!limit || !DAILY_LOSS_BASES.some((b) => b.value === d.basis) || !text(d.resetTime) || !text(d.resetZone)) return null;
    out.dailyLoss = { ...limit, basis: d.basis, resetTime: d.resetTime, resetZone: d.resetZone };
  }
  if (v.maxLoss !== undefined) {
    const limit = parseLimit(v.maxLoss);
    const m = v.maxLoss as Record<string, unknown>;
    if (!limit || (m.kind !== "static" && m.kind !== "trailing")) return null;
    if (m.trailingBase !== undefined && m.trailingBase !== "highest_balance" && m.trailingBase !== "highest_equity") return null;
    out.maxLoss = { ...limit, kind: m.kind, ...(m.kind === "trailing" && m.trailingBase ? { trailingBase: m.trailingBase } : {}) };
  }
  for (const key of ["profitTarget", "weeklyTarget", "monthlyTarget"] as const) {
    if (v[key] === undefined) continue;
    const limit = parseLimit(v[key]);
    if (!limit) return null;
    out[key] = limit;
  }
  if (v.minTradingDays !== undefined) {
    if (!num(v.minTradingDays)) return null;
    out.minTradingDays = v.minTradingDays;
  }
  for (const key of ["payoutDates", "source"] as const) {
    if (v[key] === undefined) continue;
    if (!text(v[key])) return null;
    out[key] = v[key];
  }
  return out as FirmRules;
}

/** The form as sent by the browser, rebuilt from known fields, with the session's user as owner. */
export function parseAccountInput(input: unknown, userId: string): AccountForm | null {
  if (!isObject(input)) return null;
  const { id, name, typeId, firm, stage, currency, initialBalance, baseBalance, startDate, breakevenR, enforceNewsLockout } = input;
  if (id !== NEW_ACCOUNT_ID && !isUuid(id)) return null;
  if (!text(name) || !isUuid(typeId) || !text(firm) || !text(stage) || !text(startDate)) return null;
  if (!CURRENCIES.includes(currency as Currency)) return null;
  if (!num(initialBalance) || !num(baseBalance) || !num(breakevenR) || typeof enforceNewsLockout !== "boolean") return null;
  const rules = parseRules(input.rules);
  if (!rules) return null;
  return {
    id: id as string,
    userId,
    name,
    typeId,
    firm,
    stage,
    currency: currency as Currency,
    initialBalance,
    baseBalance,
    startDate,
    // Status has its own control; a form save never changes it.
    status: "active",
    breakevenR,
    enforceNewsLockout,
    rules,
  };
}
