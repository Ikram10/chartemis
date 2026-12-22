import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { readBalanceHistory, readFillHistory, readTradeHistory, type BalanceTrade, type HistoryTrade } from "./history";

/**
 * Your closed live trades in one read each (migration 0042, readiness plan 3.3), shared by every part of
 * a request that asks for the same accounts: the figures (with grades and tags), the balances and the fills. Reads
 * only, scoped by RLS; the caller has checked the user and chosen the accounts, so live and backtest stay
 * apart. A failed read throws, never part of a history.
 */
export const HISTORY_LIMIT = 20_000;

const keyOf = (ids: readonly string[]) => [...new Set(ids)].sort().join(",");
const failed = () => new Error("Could not read your trades");
/** The code only: PGRST202 means this database doesn't have migration 0042 yet, 57014 that the read timed out. */
const unread = (error: { readonly code?: string }) => {
  console.error("history: read failed", error.code ?? "no code");
  return failed();
};

/**
 * Changes with every trade you save, edit, import, undo or remove: how many there are, and the last change. Null on a failed read.
 * React answers an identical read within one render from the first one, so each carries its own signal, which opts out.
 */
async function readVersion(): Promise<string | null> {
  const supabase = await createClient();
  const { data, count, error } = await supabase.from("trades").select("updated_at", { count: "exact" }).order("updated_at", { ascending: false }).limit(1).abortSignal(new AbortController().signal);
  return error || count === null ? null : `${count} ${data[0]?.updated_at ?? ""}`;
}

/** The version this request's figures started from: call it before the first read of the trades. */
export const tradesVersion = cache(readVersion);

/** Whether no trade changed since `tradesVersion`, so a later read belongs to the same trades. False when unsure. */
export async function tradesUnchanged(): Promise<boolean> {
  const before = await tradesVersion();
  return before !== null && before === (await readVersion());
}

const cachedHistory = cache(async (accounts: string, session: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("history_trades", { p_accounts: accounts.split(","), p_limit: HISTORY_LIMIT, ...(session ? { p_session: session } : {}) });
  if (error) throw unread(error);
  return readTradeHistory(data);
});

/** Newest close first. `more`: the oldest trades past the limit were left out. */
export const loadTradeHistory = async (accountIds: readonly string[], session = ""): Promise<{ readonly trades: readonly HistoryTrade[]; readonly more: boolean }> =>
  accountIds.length ? cachedHistory(keyOf(accountIds), session) : { trades: [], more: false };

const cachedBalances = cache(async (accounts: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("history_balances", { p_accounts: accounts.split(","), p_limit: HISTORY_LIMIT });
  if (error) throw unread(error);
  const { trades, more } = readBalanceHistory(data);
  // A balance needs every trade: past the limit there is none, rather than a wrong one.
  if (more) throw failed();
  return trades;
});

/** Every closed trade behind a balance, oldest close first; a close still to come is included, so callers bound it by the time they ask about. */
export const loadBalanceTrades = async (accountIds: readonly string[]): Promise<readonly BalanceTrade[]> => (accountIds.length ? cachedBalances(keyOf(accountIds)) : []);

const cachedFills = cache(async (accounts: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("history_fills", { p_accounts: accounts.split(","), p_limit: HISTORY_LIMIT });
  if (error) throw unread(error);
  return readFillHistory(data);
});

/** Every fill of the trades `loadTradeHistory` gives for these accounts, by trade id. */
export const loadFillHistory = async (accountIds: readonly string[]): Promise<ReturnType<typeof readFillHistory>> => (accountIds.length ? cachedFills(keyOf(accountIds)) : new Map());
