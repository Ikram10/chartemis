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

/** Room above one loss limit: money (never below 0), R (null with Risk per trade off), hit. Null when it can't be placed. */
export interface TodayRoom {
  readonly money: number;
  readonly r: number | null;
  readonly hit: boolean;
}

/** Every limit on one account (V1.1 P0-7): the firm's and your own daily stop, each null when not set. */
export interface TodayLimits {
  readonly daily: TodayRoom | null;
  readonly max: TodayRoom | null;
  /** Your own daily stop (Settings → Risk), from the day's starting balance; realised, as Progress reads it. */
  readonly own: TodayRoom | null;
  /** Still to make to the profit target: money and R (null with Risk per trade off); reached = 0 to go. */
  readonly target: { readonly money: number; readonly r: number | null; readonly reached: boolean } | null;
  readonly days: { readonly done: number; readonly minimum: number; readonly met: boolean } | null;
}

export type TodayBinding = "daily" | "max" | "own";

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
      /** The tightest limit: the firm's daily or max loss, or your own daily stop. */
      readonly binding: TodayBinding;
      readonly limits: TodayLimits;
    }
  /** An account with no loss limit placed today, but a target or minimum trading days (P0-7). */
  | { readonly id: string; readonly name: string; readonly currency: Currency; readonly state: "limits"; readonly limits: TodayLimits }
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
  /** Trades per day (P0-7): taken today against your limit; null when the limit is off or today's count isn't known. */
  readonly tradesLeft: { readonly left: number; readonly taken: number; readonly max: number } | null;
  /** Your rules in force, each a short plain line, only those set (a rule shown as a figure above is left out). */
  readonly rules: readonly string[];
  /** Nothing to show: the card is left out and Getting started leads. */
  readonly empty: boolean;
}

/** "1%", "0.5%", "−2%": at most two decimals, no float noise. */
export const pct = (v: number) => `${Number(v.toFixed(2))}%`.replace("-", "−");

type RuleKey = "dailyStop" | "tradesPerDay" | "other";

function keyedRules(settings: TradingSettings | null): { key: RuleKey; text: string }[] {
  if (!settings) return [];
  const { risk, news } = settings;
  const out: { key: RuleKey; text: string }[] = [];
  const push = (text: string, key: RuleKey = "other") => out.push({ key, text });
  if (risk.dailyStopPct !== null) push(`Stop for the day at ${pct(-Math.abs(risk.dailyStopPct))} realised`, "dailyStop");
  if (risk.maxTradesPerDay !== null) push(`At most ${risk.maxTradesPerDay} ${risk.maxTradesPerDay === 1 ? "trade" : "trades"} a day`, "tradesPerDay");
  if (risk.maxOpenRiskPct !== null) push(`At most ${pct(risk.maxOpenRiskPct)} open risk`);
  if (risk.orderType === "limit") push("Limit orders only");
  if (risk.stopNeverWidened) push("Stop never widened");
  // risk_management §4: a "warn" release is a warning, not a rule; it blocks nothing.
  const blocking = news.releases.filter((n) => n.mode !== "warn").length;
  const warnings = news.releases.length - blocking;
  if (blocking) push(`${blocking} news ${blocking === 1 ? "rule" : "rules"} on`);
  if (warnings) push(`${warnings} news ${warnings === 1 ? "warning" : "warnings"}`);
  return out;
}

export const rulesInForce = (settings: TradingSettings | null): string[] => keyedRules(settings).map((r) => r.text);

const room = (row: ChallengeView["daily"] | ChallengeView["maxLoss"]): TodayRoom | null =>
  row && (row.state === "clear" || row.state === "hit") && row.room !== null ? { money: Math.max(0, row.room), r: row.roomR === null ? null : Math.max(0, row.roomR), hit: row.state === "hit" } : null;

/**
 * Every limit on one account, from the challenge card's own figures, plus your own daily stop
 * (risk_management §3: realised, from the day's starting balance; exactly at it is met, Q64, so no room is left).
 */
export function todayLimits(view: ChallengeView, dailyStopPct: number | null = null): TodayLimits {
  const own =
    dailyStopPct === null
      ? null
      : (() => {
          // Your day, as Progress reads it: from midnight in your zone, hit once the day's lowest realised
          // balance reached the stop, even if a later win recovered it (rules-auditor D1, D2). A tolerance
          // keeps an exact −2.00% from summed nets as hit (Q64, D3).
          const floor = view.ownDay.startBalance * (1 - Math.abs(dailyStopPct) / 100);
          const hit = view.ownDay.lowBalance - floor <= 1e-6 * view.ownDay.startBalance;
          const money = hit ? 0 : Math.max(0, view.balance - floor);
          return { money, r: view.oneR ? money / view.oneR : null, hit };
        })();
  const target = view.target
    ? (() => {
        const money = Math.max(0, view.target.balance - view.balance);
        return { money, r: view.oneR ? money / view.oneR : null, reached: view.target.reached };
      })()
    : null;
  return { daily: room(view.daily), max: room(view.maxLoss), own, target, days: view.tradingDays };
}

/**
 * @param tradesToday your trades opened today on Today's accounts (Q145), for Trades per day; omitted
 * or null when it isn't known, so nothing is shown rather than a guess.
 */
export function todayView({ now, settings, accounts, tradesToday = null }: { now: SessionNow; settings: TradingSettings | null; accounts: readonly TodayAccount[]; tradesToday?: number | null }): TodayView {
  const weekday = WEEKDAY[new Date(Date.UTC(now.year, now.month - 1, now.day)).getUTCDay()]!;
  const date = `${weekday}, ${now.day} ${MONTH[now.month - 1]}`;
  const nextOpen = settings && settings.sessions.length ? sessionPhase(now, settings).next : null;
  // Active accounts whose firm limits say what can still be lost today (a hit limit shows as 0), or
  // that need live equity first; an account with no loss limit has no row.
  const buffers: TodayBuffer[] = accounts
    .filter((a) => a.active)
    .flatMap(({ id, name, currency, view }): TodayBuffer[] => {
      const limits = todayLimits(view, settings?.risk.dailyStopPct ?? null);
      if (!view.today && [view.daily?.state, view.maxLoss?.state].includes("needs-equity")) return [{ id, name, currency, state: "needs-equity" }];
      // The hero is the tightest of the firm's limits and your own daily stop (ui-reviewer, P0-7).
      const rooms = (["daily", "max", "own"] as const).flatMap((key) => (limits[key] ? [{ key, room: limits[key]! }] : []));
      const tightest = rooms.reduce<(typeof rooms)[number] | null>((best, x) => (!best || x.room.money < best.room.money ? x : best), null);
      if (tightest) return [{ id, name, currency, state: "known", money: tightest.room.money, r: tightest.room.r, binding: tightest.key, limits }];
      if (limits.target || limits.days) return [{ id, name, currency, state: "limits", limits }];
      return [];
    });
  const risk =
    settings && (settings.risk.maxRiskPct !== null || settings.risk.discretionRiskPct !== null)
      ? { perTrade: settings.risk.maxRiskPct, discretionary: settings.risk.discretionRiskPct }
      : null;
  const max = settings?.risk.maxTradesPerDay ?? null;
  const tradesLeft = max !== null && tradesToday !== null ? { left: Math.max(0, max - tradesToday), taken: tradesToday, max } : null;
  // Trades per day shows as its own count, so its rule line isn't repeated.
  const ownShown = buffers.some((b) => b.state === "known" && b.limits.own);
  const rules = keyedRules(settings)
    .filter((r) => !(r.key === "tradesPerDay" && tradesLeft) && !(r.key === "dailyStop" && ownShown))
    .map((r) => r.text);
  return { date, nextOpen, buffers, risk, tradesLeft, rules, empty: !nextOpen && !buffers.length && !risk && !rules.length && !tradesLeft };
}
