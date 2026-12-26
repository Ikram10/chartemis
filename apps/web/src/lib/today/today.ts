/**
 * The Today card (3R-iv; ux-review §4.4 J3, §6.4, A9): what a trader checks before the session,
 * from what exists before any trade. Pure, so the lab and the app share it.
 *
 * Shown (simplified, Ikram 5 Dec 2026): the date in your time zone, the next session that allows
 * entries, what each account can still lose today (money and R, from `challengeView`) with every loss
 * limit behind it, your risk per trade and the trades left today. The profit target and trading days
 * stay on the challenge cards; your rules stay in Settings.
 */
import type { TradingSettings } from "@chartemis/core";
import { sessionPhase, type SessionNow } from "@/components/shell/session-indicator";
import type { ChallengeView } from "@/lib/accounts/challenge";
import type { OpenAsk } from "@/lib/accounts/open-equity";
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
  /** The room may be overstated: its floor trails a high that wasn't typed (P0-5). */
  readonly estimate: boolean;
}

/** Open P&L for an account whose firm limit is measured from equity (P0-5): what to ask, and what was typed. */
export interface TodayOpen {
  readonly asks: readonly OpenAsk[];
  readonly entry: ChallengeView["open"];
}

/** Every loss limit on one account (V1.1 P0-7): the firm's daily and max loss, and your own daily stop; each null when not set. */
export interface TodayLimits {
  readonly daily: TodayRoom | null;
  readonly max: TodayRoom | null;
  /** Your own daily stop (Settings → Risk), from the day's starting balance; realised, as Progress reads it. */
  readonly own: TodayRoom | null;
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
      /** 1R in money on this account (your Risk per trade × its balance), or null when Risk per trade is off. */
      readonly oneR: number | null;
      /** Null unless a firm limit on the account is measured from equity. */
      readonly open: TodayOpen | null;
    }
  /** A limit measured from equity can't be placed until open P&L is typed (Q94, P0-5), as on the challenge card. */
  | { readonly id: string; readonly name: string; readonly currency: Currency; readonly state: "needs-equity"; readonly open: TodayOpen };

export interface TodayView {
  /** "Thu, 26 Nov". */
  readonly date: string;
  /** "London opens in 0h 42m", or null with no sessions or none left today; a session your news rules block today is skipped. */
  readonly nextOpen: string | null;
  /** "New York blocked today (FOMC)": sessions your news rules block today, or null (ux-reviewer, 5 Dec 2026). */
  readonly blocked: string | null;
  readonly buffers: readonly TodayBuffer[];
  /** Risk per trade and the discretionary cap, %; each null when off. Null when neither is set. 1R on each buffer is the per-trade figure (D3). */
  readonly risk: { readonly perTrade: number | null; readonly discretionary: number | null } | null;
  /** Trades per day (P0-7): taken today against your limit; null when the limit is off or today's count isn't known. */
  readonly tradesLeft: { readonly left: number; readonly taken: number; readonly max: number } | null;
  /** Nothing to show: the card is left out and Getting started leads. */
  readonly empty: boolean;
}

/** "1%", "0.5%", "−2%": at most two decimals, no float noise. */
export const pct = (v: number) => `${Number(v.toFixed(2))}%`.replace("-", "−");

const room = (row: ChallengeView["daily"] | ChallengeView["maxLoss"]): TodayRoom | null =>
  row && (row.state === "clear" || row.state === "hit") && row.room !== null
    ? { money: Math.max(0, row.room), r: row.roomR === null ? null : Math.max(0, row.roomR), hit: row.state === "hit", estimate: row.estimate }
    : null;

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
          return { money, r: view.oneR ? money / view.oneR : null, hit, estimate: false };
        })();
  return { daily: room(view.daily), max: room(view.maxLoss), own };
}

export type LeftToday =
  /** The least room before any limit: the firm's daily or max loss, or your own daily stop. */
  | (TodayRoom & { readonly state: "known"; readonly binding: TodayBinding; readonly limits: TodayLimits })
  /** A limit measured from equity can't be placed until open P&L is typed (P0-5). */
  | { readonly state: "needs-equity" };

/**
 * What an account can still lose today, or null with no loss limit. The one answer for the Today
 * card and the account page, so they never show two figures under one label.
 */
export function leftToday(view: ChallengeView, dailyStopPct: number | null = null): LeftToday | null {
  if (!view.today && [view.daily?.state, view.maxLoss?.state].includes("needs-equity")) return { state: "needs-equity" };
  const limits = todayLimits(view, dailyStopPct);
  const rooms = (["daily", "max", "own"] as const).flatMap((binding) => (limits[binding] ? [{ binding, ...limits[binding] }] : []));
  const tightest = rooms.reduce<(typeof rooms)[number] | null>((best, x) => (!best || x.money < best.money ? x : best), null);
  return tightest ? { state: "known", ...tightest, limits } : null;
}

/**
 * @param tradesToday your trades opened today on Today's accounts (Q145), for Trades per day; omitted
 * or null when it isn't known, so nothing is shown rather than a guess.
 */
export function todayView({
  now,
  settings,
  accounts,
  tradesToday = null,
  blocks = [],
}: {
  now: SessionNow;
  settings: TradingSettings | null;
  accounts: readonly TodayAccount[];
  tradesToday?: number | null;
  /** Today's releases that block a session (news lines with `blocks`): the session id and the release's name. */
  blocks?: readonly { readonly session: string; readonly name: string }[];
}): TodayView {
  const weekday = WEEKDAY[new Date(Date.UTC(now.year, now.month - 1, now.day)).getUTCDay()]!;
  const date = `${weekday}, ${now.day} ${MONTH[now.month - 1]}`;
  const known = blocks.filter((b) => settings?.sessions.some((s) => s.id === b.session));
  const nextOpen = settings && settings.sessions.length ? sessionPhase(now, settings, new Set(known.map((b) => b.session))).next : null;
  const bySession = new Map<string, string[]>();
  for (const b of known) bySession.set(b.session, [...(bySession.get(b.session) ?? []), b.name]);
  const blocked = bySession.size
    ? [...bySession].map(([id, names]) => `${settings!.sessions.find((s) => s.id === id)!.label} blocked today (${[...new Set(names)].join(", ")})`).join(" · ")
    : null;
  // Active accounts whose firm limits say what can still be lost today (a hit limit shows as 0), or
  // that need live equity first; an account with no loss limit has no row.
  const buffers: TodayBuffer[] = accounts
    .filter((a) => a.active)
    .flatMap(({ id, name, currency, view }): TodayBuffer[] => {
      // The hero is the tightest of the firm's limits and your own daily stop (ui-reviewer, P0-7).
      const left = leftToday(view, settings?.risk.dailyStopPct ?? null);
      if (!left) return [];
      const open = view.openAsks.length ? { asks: view.openAsks, entry: view.open } : null;
      if (left.state === "needs-equity") return [{ id, name, currency, state: "needs-equity", open: open ?? { asks: [], entry: null } }];
      return [{ id, name, currency, state: "known", money: left.money, r: left.r, binding: left.binding, limits: left.limits, oneR: view.oneR, open }];
    });
  const risk =
    settings && (settings.risk.maxRiskPct !== null || settings.risk.discretionRiskPct !== null)
      ? { perTrade: settings.risk.maxRiskPct, discretionary: settings.risk.discretionRiskPct }
      : null;
  const max = settings?.risk.maxTradesPerDay ?? null;
  const tradesLeft = max !== null && tradesToday !== null ? { left: Math.max(0, max - tradesToday), taken: tradesToday, max } : null;
  return { date, nextOpen, blocked, buffers, risk, tradesLeft, empty: !nextOpen && !buffers.length && !risk && !tradesLeft };
}

export type KnownBuffer = Extract<TodayBuffer, { state: "known" }>;

/** Hit first, then the least room: in R where both have it, else in money within one currency. */
export const byRoom = (a: KnownBuffer, b: KnownBuffer) => {
  const hit = Number(b.money <= 0) - Number(a.money <= 0);
  if (hit) return hit;
  if (a.r !== null && b.r !== null) return a.r - b.r;
  return a.currency === b.currency ? a.money - b.money : 0;
};

/** The account that leads the Today card (and the Dashboard's Today banner, audit P0-3): the least room left today. */
export function tightestBuffer(view: TodayView): KnownBuffer | null {
  return view.buffers.filter((b): b is KnownBuffer => b.state === "known").sort(byRoom)[0] ?? null;
}

/**
 * How many full-risk trades the tightest loss room covers, when that is fewer than the trades left (V1.2 P2-c):
 * "3 left", but only 2R of room means the third can't be taken at full risk. Null when the room covers them all,
 * no 1R is known (Risk per trade off), or no trades-per-day limit is set. With several accounts, the tightest.
 */
export function fullRiskRoom(view: TodayView): number | null {
  if (!view.tradesLeft || view.tradesLeft.left === 0) return null;
  const rs = view.buffers.flatMap((b) => (b.state === "known" && b.r !== null && b.money > 0 ? [b.r] : []));
  if (!rs.length) return null;
  const covers = Math.floor(Math.min(...rs) + 1e-9);
  return covers < view.tradesLeft.left ? covers : null;
}

export const BINDING_WORDS: Readonly<Record<TodayBinding, string>> = { daily: "the daily loss limit", max: "the max loss limit", own: "your daily stop" };

/**
 * When to stop trading today (V1.1 P1-12, v1-trader-review F8): a loss limit hit, less than 1R of room
 * left before the tightest limit, or your trades for the day taken. A warning, never a block; each
 * reason names its account. Empty = carry on.
 */
export function stopSignals(view: TodayView): string[] {
  const out: string[] = [];
  for (const b of view.buffers) {
    if (b.state !== "known") continue;
    const of = view.buffers.length > 1 ? ` on ${b.name}` : "";
    if (b.limits[b.binding]?.hit) out.push(`${BINDING_WORDS[b.binding][0]!.toUpperCase()}${BINDING_WORDS[b.binding].slice(1)} is hit${of}.`);
    else if (b.r !== null && b.r < 1) out.push(`Less than 1R left before ${BINDING_WORDS[b.binding]}${of}.`);
  }
  if (view.tradesLeft && view.tradesLeft.left === 0) {
    const { taken, max } = view.tradesLeft;
    out.push(taken > max ? `You've taken ${taken} trades today; your limit is ${max}.` : `You've taken your ${max} ${max === 1 ? "trade" : "trades"} for today.`);
  }
  return out;
}
