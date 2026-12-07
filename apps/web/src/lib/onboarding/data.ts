import "server-only";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { GETTING_STARTED_COOKIE, setupSteps, type SetupStep } from "./steps";

/**
 * Trades not archived on your live accounts, counted without reading them: a backtest trade doesn't
 * tick "Your first live trade" while the Dashboard still has none to show (V1.2 P0-1, Ikram 6 Dec 2026).
 */
async function countTrades(): Promise<number> {
  const ids = (await loadSelection()).liveAccounts.map((a) => a.id);
  if (!ids.length) return 0;
  const supabase = await createClient();
  const { count, error } = await supabase.from("trades").select("id", { count: "exact", head: true }).in("account_id", ids).eq("trade_type", "live").is("archived_at", null);
  if (error || count === null) throw new Error("Could not read your trades");
  return count;
}

/** Active models, counted without reading them (and without `loadLibrary`'s first-use write). */
async function countModels(): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase.from("models").select("id", { count: "exact", head: true }).is("archived_at", null);
  if (error || count === null) throw new Error("Could not read your models");
  return count;
}

export interface SetupProgress {
  readonly steps: readonly SetupStep[];
  /** Dismissed by this user in this browser. */
  readonly dismissed: boolean;
}

/**
 * Getting started on the Dashboard: each step ticked from the user's saved data. Reads only. The
 * dismiss cookie holds the user's id, so it never hides the card for another account in the browser.
 * The card is optional: if a read fails it is simply not shown (null), never the whole Dashboard's
 * error. A sign-in redirect still wins.
 */
export const loadSetupProgress = cache(async (pathname: string): Promise<SetupProgress | null> => {
  try {
    // `loadSelection`'s `liveAccounts` is every live account; its `selection` is the chosen set, not used here.
    const [{ user, data: models }, { data: trades }, saved, { data: { liveAccounts } }, store] = await Promise.all([
      loadForUser(pathname, countModels),
      loadForUser(pathname, countTrades),
      loadTradingSettings(pathname),
      loadForUser(pathname, loadSelection),
      cookies(),
    ]);
    const settings = saved.settings;
    const steps = setupSteps({
      instruments: saved.instruments.filter((i) => !i.archived).length,
      sessions: settings?.sessions.length ?? 0,
      // Every live account, archived ones included: archiving doesn't undo the step (not the selected set).
      // The backtest account New session makes (Q195) doesn't tick it (V1.2 P0-1).
      accounts: liveAccounts.length,
      riskSet: settings?.risk.maxRiskPct != null,
      models,
      trades,
    });
    return { steps, dismissed: store.get(GETTING_STARTED_COOKIE)?.value === user.id };
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
});
