/**
 * An account's firm rules as plain sentences (3R-ii-b, UX review A3), for the account page's
 * status view. Money goes through the caller's formatter, so privacy can mask it (Q49).
 */

import { limitInMoney } from "./challenge";
import { DAILY_LOSS_BASES, type AccountForm, type FirmLimitForm } from "./model";

const basisLabel = (basis: string) => (DAILY_LOSS_BASES.find((b) => b.value === basis)?.label ?? basis).toLowerCase();

/** "5% ($5,000)" or "$5,000". */
function limitText(l: FirmLimitForm, base: number, money: (n: number) => string): string {
  if (l.mode === "amount") return money(l.value);
  return base > 0 ? `${l.value}% (${money(limitInMoney(l, base))})` : `${l.value}%`;
}

export function ruleSentences(account: AccountForm, money: (n: number) => string): string[] {
  const r = account.rules;
  const base = account.baseBalance > 0 ? account.baseBalance : account.initialBalance;
  const out: string[] = [];
  if (r.dailyLoss)
    out.push(
      `Lose no more than ${limitText(r.dailyLoss, base, money)} in a day, counted from the ${basisLabel(r.dailyLoss.basis)}; the day starts at ${r.dailyLoss.resetTime} ${r.dailyLoss.resetZone.replaceAll("_", " ")}.`,
    );
  if (r.maxLoss)
    out.push(
      `Never lose more than ${limitText(r.maxLoss, base, money)} in all; the floor ${
        r.maxLoss.kind === "static" ? "stays fixed" : r.maxLoss.trailingBase === "highest_equity" ? "trails the highest equity" : "trails the highest balance"
      }.`,
    );
  if (r.profitTarget) out.push(`Reach ${limitText(r.profitTarget, base, money)} profit to pass.`);
  if (r.minTradingDays !== undefined) out.push(`Trade on at least ${r.minTradingDays} ${r.minTradingDays === 1 ? "day" : "days"}.`);
  if (r.weeklyTarget) out.push(`Aim for ${limitText(r.weeklyTarget, base, money)} a week.`);
  if (r.monthlyTarget) out.push(`Aim for ${limitText(r.monthlyTarget, base, money)} a month.`);
  if (r.payoutDates) out.push(`Payouts: ${r.payoutDates}.`);
  return out;
}
