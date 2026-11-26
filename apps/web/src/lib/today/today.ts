/**
 * The Today card (3R-iv; ux-review §4.4 J3, §6.4, A9): what a trader checks before the session,
 * from what exists before any trade. Pure, so the lab and the app share it.
 *
 * Shown: the date in your time zone, the next session that allows entries, what each account can
 * still lose today (money and R, from `challengeView`), your risk per trade, and the rules you have
 * set. Hidden until real (Ikram, 26 Nov): calendar events (no calendar source before Phase 4),
 * yesterday's discipline and the grading count (no trades yet), and the drawdown state.
 */
import type { TradingSettings } from "@chartemis/core";
import { sessionPhase, type SessionNow } from "@/components/shell/session-indicator";
import type { ChallengeView } from "@/lib/accounts/challenge";
import type { Currency } from "@/lib/accounts/model";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export interface TodayAccount {
  readonly id: string;
  readonly name: string;
  readonly currency: Currency;
  /** An archived account has no day to trade (Q89), so it gets no row. */
  readonly active: boolean;
  readonly view: ChallengeView;
}

export type TodayBuffer =
  | {
      readonly id: string;
      readonly name: string;
      readonly currency: Currency;
      readonly state: "known";
      /** What can still be lost today, in the account's currency (never added across accounts). */
      readonly money: number;
      /** The same in R (your Risk per trade × the balance), or null when Risk per trade is off. */
      readonly r: number | null;
      readonly binding: "daily" | "max";
    }
  /** A limit measured from equity can't be placed before trades bring live equity (Q94), as on the challenge card. */
  | { readonly id: string; readonly name: string; readonly currency: Currency; readonly state: "needs-equity" };

export interface TodayView {
  /** "Thu, 26 Nov". */
  readonly date: string;
  /** "London opens in 0h 42m", or null with no sessions or none left today. */
  readonly nextOpen: string | null;
  readonly buffers: readonly TodayBuffer[];
  /** Risk per trade and the discretionary cap, %; each null when off. Null when neither is set. 1R on each buffer is the per-trade figure (D3). */
  readonly risk: { readonly perTrade: number | null; readonly discretionary: number | null } | null;
  /** Your rules in force, each a short plain line, only those set. */
  readonly rules: readonly string[];
  /** Nothing to show: the card is left out and Getting started leads. */
  readonly empty: boolean;
}

/** "1%", "0.5%", "−2%": at most two decimals, no float noise. */
export const pct = (v: number) => `${Number(v.toFixed(2))}%`.replace("-", "−");

export function rulesInForce(settings: TradingSettings | null): string[] {
  if (!settings) return [];
  const { risk, news } = settings;
  const out: string[] = [];
  if (risk.dailyStopPct !== null) out.push(`Stop for the day at ${pct(risk.dailyStopPct)} realised`);
  if (risk.maxTradesPerDay !== null) out.push(`At most ${risk.maxTradesPerDay} ${risk.maxTradesPerDay === 1 ? "trade" : "trades"} a day`);
  if (risk.maxOpenRiskPct !== null) out.push(`At most ${pct(risk.maxOpenRiskPct)} open risk`);
  if (risk.orderType === "limit") out.push("Limit orders only");
  if (risk.stopNeverWidened) out.push("Stop never widened");
  // risk_management §4: a "warn" release is a warning, not a rule; it blocks nothing.
  const blocking = news.releases.filter((n) => n.mode !== "warn").length;
  const warnings = news.releases.length - blocking;
  if (blocking) out.push(`${blocking} news ${blocking === 1 ? "rule" : "rules"} on`);
  if (warnings) out.push(`${warnings} news ${warnings === 1 ? "warning" : "warnings"}`);
  return out;
}

export function todayView({ now, settings, accounts }: { now: SessionNow; settings: TradingSettings | null; accounts: readonly TodayAccount[] }): TodayView {
  const weekday = WEEKDAY[new Date(Date.UTC(now.year, now.month - 1, now.day)).getUTCDay()]!;
  const date = `${weekday}, ${now.day} ${MONTH[now.month - 1]}`;
  const nextOpen = settings && settings.sessions.length ? sessionPhase(now, settings).next : null;
  // Active accounts whose firm limits say what can still be lost today (a hit limit shows as 0), or
  // that need live equity first; an account with no loss limit has no row.
  const buffers: TodayBuffer[] = accounts
    .filter((a) => a.active)
    .flatMap(({ id, name, currency, view }): TodayBuffer[] => {
      if (view.today)
        return [{ id, name, currency, state: "known", money: Math.max(0, view.today.money), r: view.today.r === null ? null : Math.max(0, view.today.r), binding: view.today.binding }];
      if ([view.daily?.state, view.maxLoss?.state].includes("needs-equity")) return [{ id, name, currency, state: "needs-equity" }];
      return [];
    });
  const risk =
    settings && (settings.risk.maxRiskPct !== null || settings.risk.discretionRiskPct !== null)
      ? { perTrade: settings.risk.maxRiskPct, discretionary: settings.risk.discretionRiskPct }
      : null;
  const rules = rulesInForce(settings);
  return { date, nextOpen, buffers, risk, rules, empty: !nextOpen && !buffers.length && !risk && !rules.length };
}
