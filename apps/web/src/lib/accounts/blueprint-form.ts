/**
 * Blueprints and the account form (3R-ii-b). A blueprint's rules (core `BlueprintRules`, limits as
 * `{ kind, pct | amount }`) map to the form's firm rules (`{ mode, value }`) and back, so the add
 * flow can start from a blueprint and an account can be saved as one. Nothing here adds a value:
 * every figure comes from the blueprint or the account.
 */

import { categoryOfType, type AccountCategory, type BlueprintRules, type FirmLimit, type SystemBlueprint } from "@chartemis/core";
import type { AccountForm, AccountTypeOption, Currency, FirmLimitForm, FirmRules } from "./model";

const toForm = (l: FirmLimit): FirmLimitForm => (l.kind === "pct" ? { mode: "pct", value: l.pct } : { mode: "amount", value: l.amount });
const toLimit = (l: FirmLimitForm): FirmLimit => (l.mode === "pct" ? { kind: "pct", pct: l.value } : { kind: "amount", amount: l.value });

/** A blueprint's rules as the form's firm rules. A blueprint never carries payout dates or a source. */
export function rulesToForm(r: BlueprintRules): FirmRules {
  return {
    ...(r.dailyLoss && {
      dailyLoss: { ...toForm(r.dailyLoss.limit), basis: r.dailyLoss.basis, resetTime: r.dailyLoss.resetTime.slice(0, 5), resetZone: r.dailyLoss.resetZone },
    }),
    ...(r.maxLoss && {
      maxLoss: { ...toForm(r.maxLoss.limit), kind: r.maxLoss.kind, ...(r.maxLoss.trailingBase && { trailingBase: r.maxLoss.trailingBase }) },
    }),
    ...(r.profitTarget && { profitTarget: toForm(r.profitTarget) }),
    ...(r.weeklyTarget && { weeklyTarget: toForm(r.weeklyTarget) }),
    ...(r.monthlyTarget && { monthlyTarget: toForm(r.monthlyTarget) }),
    ...(r.minTradingDays !== undefined && { minTradingDays: r.minTradingDays }),
  };
}

/** An account's firm rules as a blueprint's: the limits only (payout dates and the source stay with the account). */
export function formToRules(f: FirmRules): BlueprintRules {
  return {
    ...(f.dailyLoss && { dailyLoss: { limit: toLimit(f.dailyLoss), basis: f.dailyLoss.basis, resetTime: f.dailyLoss.resetTime, resetZone: f.dailyLoss.resetZone } }),
    ...(f.maxLoss && { maxLoss: { limit: toLimit(f.maxLoss), kind: f.maxLoss.kind, ...(f.maxLoss.trailingBase && { trailingBase: f.maxLoss.trailingBase }) } }),
    ...(f.profitTarget && { profitTarget: toLimit(f.profitTarget) }),
    ...(f.weeklyTarget && { weeklyTarget: toLimit(f.weeklyTarget) }),
    ...(f.monthlyTarget && { monthlyTarget: toLimit(f.monthlyTarget) }),
    // 0 minimum days (older rows) means none in a blueprint.
    ...(f.minTradingDays ? { minTradingDays: f.minTradingDays } : {}),
  };
}

/** An account type's category: stored from 0017, worked out from its name and backtest flag until then. */
export const typeCategory = (t: AccountTypeOption): AccountCategory => t.category ?? categoryOfType(t);

/** The first of your types in a category, or null (you may have renamed or never had one). */
export const typeForCategory = (types: readonly AccountTypeOption[], category: AccountCategory): AccountTypeOption | null =>
  types.find((t) => typeCategory(t) === category) ?? null;

/** A blueprint you saved from an account (0017 `account_blueprints`). */
export interface MyBlueprint {
  readonly id: string;
  readonly name: string;
  readonly category: AccountCategory;
  readonly firm: string;
  readonly currency: Currency;
  readonly size: number;
  readonly breakevenR: number;
  readonly rules: BlueprintRules;
  readonly fromAccountId: string | null;
}

/** What a blueprint starts the form with. The name and dates are always yours to fill. */
export function applyBlueprint(
  form: AccountForm,
  blueprint: { readonly category: AccountCategory; readonly rules: BlueprintRules; readonly firm?: string; readonly currency?: Currency; readonly size?: number; readonly breakevenR?: number },
  types: readonly AccountTypeOption[],
): AccountForm {
  const type = typeForCategory(types, blueprint.category);
  const size = blueprint.size ?? (form.initialBalance > 0 ? form.initialBalance : 0);
  return {
    ...form,
    // None of your types is in this category (renamed, say): step 2 asks you to choose one.
    typeId: type?.id ?? "",
    firm: blueprint.firm ?? form.firm,
    currency: blueprint.currency ?? form.currency,
    initialBalance: size,
    baseBalance: size,
    breakevenR: blueprint.breakevenR ?? form.breakevenR,
    rules: rulesToForm(blueprint.rules),
  };
}

/** Saving an account as a blueprint: its category, firm, currency, size and limits; never its name or dates. */
export function blueprintFromAccount(account: AccountForm, types: readonly AccountTypeOption[], name: string, id: string): MyBlueprint {
  const type = types.find((t) => t.id === account.typeId);
  return {
    id,
    name: name.trim(),
    category: type ? typeCategory(type) : "custom",
    firm: account.firm,
    currency: account.currency,
    // The base balance, which every % limit uses and no loss limit can exceed, so the blueprint always fits.
    size: account.baseBalance,
    breakevenR: account.breakevenR,
    rules: formToRules(account.rules),
    fromAccountId: account.id,
  };
}

export type { SystemBlueprint };
