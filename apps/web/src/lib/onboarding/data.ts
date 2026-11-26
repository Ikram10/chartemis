import "server-only";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { GETTING_STARTED_COOKIE, setupSteps, type SetupStep } from "./steps";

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
    // `loadSelection`'s `accounts` is every account; its `selection` is the chosen set, not used here.
    const [{ user, data: models }, saved, { data: { accounts } }, store] = await Promise.all([
      loadForUser(pathname, countModels),
      loadTradingSettings(pathname),
      loadForUser(pathname, loadSelection),
      cookies(),
    ]);
    const settings = saved.settings;
    const steps = setupSteps({
      instruments: saved.instruments.filter((i) => !i.archived).length,
      sessions: settings?.sessions.length ?? 0,
      // Every account, archived ones included: archiving doesn't undo the step (not the selected set).
      accounts: accounts.length,
      riskSet: settings?.risk.maxRiskPct != null,
      models,
    });
    return { steps, dismissed: store.get(GETTING_STARTED_COOKIE)?.value === user.id };
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
});
