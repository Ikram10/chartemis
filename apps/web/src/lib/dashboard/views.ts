import "server-only";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { challengeView, type ChallengeView } from "@/lib/accounts/challenge";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import type { AccountForm } from "@/lib/accounts/model";
import { openCookieName, openDay, readOpenCookie } from "@/lib/accounts/open-equity";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { loadForUser, requireUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import { loadAccountTrades } from "@/lib/trades/ledger";

/**
 * The selected accounts' ledgers and their firm-limit views as of now, for the Dashboard and Today
 * (4D-i): one calculation per request and page. Reads only, after the sign-in check.
 */
export const accountTradesFor = cache(async (pathname: string) => {
  const [{ user, data: sel }, saved] = await Promise.all([loadForUser(pathname, loadSelection), loadTradingSettings(pathname)]);
  const { selection } = sel;
  const now = new Date();
  // A failed read must not take the whole page down: the cards fall back to the base balance
  // and the figures say they couldn't be read.
  let trades: Awaited<ReturnType<typeof loadAccountTrades>> = new Map();
  let failed = false;
  try {
    // UTC until a time zone is saved: a payout or reset can be there before any setting is.
    trades = await loadAccountTrades(selection.accounts, saved.settings?.timeZone ?? "UTC", now);
  } catch (e) {
    unstable_rethrow(e);
    failed = true;
  }
  return { user, selection, saved, now, trades, failed };
});

export interface AccountStanding {
  readonly account: AccountForm;
  readonly view: ChallengeView;
  /** Nothing has moved the balance yet: it is the base balance. */
  readonly noTrades: boolean;
}

/** One calculation for every page that shows where an account stands, so no two of them can disagree. */
async function standings(
  accounts: readonly AccountForm[],
  { userId, saved, now, trades }: { userId: string; saved: Awaited<ReturnType<typeof loadTradingSettings>>; now: Date; trades: Awaited<ReturnType<typeof loadAccountTrades>> },
): Promise<AccountStanding[]> {
  const [types, store] = await Promise.all([loadAccountTypes(), cookies()]);
  const backtest = backtestTypeIds(types);
  // Your Risk per trade, for what can still be lost today in R (D3); null when off.
  const maxRiskPct = saved.settings?.risk.maxRiskPct ?? null;
  return accounts
    .filter((account) => !backtest.has(account.typeId))
    .map((account) => {
      const ledger = trades.get(account.id)?.ledger;
      // Open P&L typed in this browser for today's firm day (P0-5); another user's or day's is ignored.
      const zone = saved.settings?.timeZone ?? "UTC";
      let open = null;
      try {
        open = readOpenCookie(store.get(openCookieName(account.id))?.value, userId, openDay(account.rules, now, zone).key, now.getTime());
      } catch {
        // A reset zone that can't be read: no entry applies, the limit stays "needs live equity".
      }
      // Q94, Q96: before any trade the account is measured from its base balance. Equity is the
      // realised balance until open positions are tracked (no price data in Phase 4).
      const view = ledger
        ? challengeView({ account, balance: ledger.balance, equity: ledger.balance, dayStartBalance: ledger.dayStartBalance, ownDay: ledger.ownDay, highestBalance: ledger.peak, tradingDays: ledger.tradingDays, now, maxRiskPct, open })
        : challengeView({ account, balance: account.baseBalance, equity: account.baseBalance, dayStartBalance: account.baseBalance, highestBalance: account.baseBalance, tradingDays: 0, now, maxRiskPct, open });
      return { account, view, noTrades: !ledger || (ledger.trades === 0 && ledger.balance === account.baseBalance) };
    });
}

/**
 * Each selected account's firm limits as of now: the Today card and the challenge cards. Null when the
 * trades couldn't be read. Backtest accounts are left out: firm rules don't apply to them (Q182).
 * Accounts with no firm limit stay in, so Today can show your own daily stop on them (P0-7);
 * the challenge cards leave them out.
 */
export const challengeViewsFor = cache(async (pathname: string) => {
  const { user, selection, saved, now, trades, failed } = await accountTradesFor(pathname);
  return failed ? null : standings(selection.accounts, { userId: user.id, saved, now, trades });
});

/** Where these accounts stand now, whatever the header selects (Settings → Accounts). Null when their trades couldn't be read. */
export async function accountStandings(pathname: string, accounts: readonly AccountForm[]): Promise<AccountStanding[] | null> {
  const [user, saved, types] = await Promise.all([requireUser(pathname), loadTradingSettings(pathname), loadAccountTypes()]);
  const now = new Date();
  const backtest = backtestTypeIds(types);
  const live = accounts.filter((a) => !backtest.has(a.typeId));
  try {
    const trades = await loadAccountTrades(live, saved.settings?.timeZone ?? "UTC", now);
    return await standings(live, { userId: user.id, saved, now, trades });
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}
