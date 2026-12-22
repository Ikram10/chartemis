import "server-only";
import { emptyTradingSettings, type TradingSettings } from "@chartemis/core";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import type { IndicatorSettings } from "@/components/shell/session-indicator";
import type { InstrumentRow, SettingsInit } from "@/components/trading-settings/store";
import { loadForUser } from "@/lib/auth/user";
import { STARTER_TRADING } from "@/lib/models/templates";
import { createClient } from "@/lib/supabase/server";
import { instrumentFromRow, settingsFromRow } from "./mapping";

export interface SavedSettings {
  /** Null before the first save: the pages then show empty settings (every rule off). */
  readonly settings: TradingSettings | null;
  readonly instruments: readonly InstrumentRow[];
  readonly revs: { readonly settings: number; readonly instruments: number };
}

async function readRows(): Promise<SavedSettings> {
  const supabase = await createClient();
  const [settings, instruments] = await Promise.all([
    supabase.from("trading_settings").select("*").maybeSingle(),
    supabase.from("instruments").select("*").order("sort").order("id").limit(1000),
  ]);
  if (settings.error) throw new Error("Could not read your trading settings");
  if (instruments.error || !instruments.data) throw new Error("Could not read your instruments");
  if (instruments.data.length >= 1000) throw new Error("Too many instruments to read at once");
  const row = settings.data;
  return {
    // A baseline row (instruments saved first) has settings rev 0: nothing set up yet.
    settings: row && row.rev > 0 ? settingsFromRow(row) : null,
    instruments: instruments.data.map(instrumentFromRow),
    revs: { settings: row?.rev ?? 0, instruments: row?.instruments_rev ?? 0 },
  };
}

/** One read per request, whichever page, title or shell part asks first (D10). The callers check the user. */
export const readTradingSettings = cache(readRows);

/** The signed-in user's trading settings and instruments. Reads only: nothing is written on a visit. */
export const loadTradingSettings = cache(async (pathname: string): Promise<SavedSettings> => (await loadForUser(pathname, readTradingSettings)).data);

/** What the settings pages start from: the saved settings, or empty ones (the browser fills its time zone). */
export const settingsOrEmpty = (saved: SavedSettings): TradingSettings => saved.settings ?? emptyTradingSettings("UTC");

/**
 * The four settings pages' shared start (their layout). It does not check the user: each page does,
 * and redirects first; RLS returns nothing to anyone else.
 */
export async function loadSettingsInit(): Promise<SettingsInit> {
  const saved = await readRows();
  return { settings: settingsOrEmpty(saved), instruments: saved.instruments, revs: saved.revs, template: STARTER_TRADING };
}

/**
 * The top bar's session moon: the user's clock and sessions, or null (signed out, nothing saved, or
 * no sessions). Never redirects and never throws: the page itself checks the user.
 */
export const loadIndicatorSettings = cache(async (): Promise<IndicatorSettings | null> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("trading_settings").select("*").maybeSingle();
    if (!data || data.rev === 0) return null;
    const s = settingsFromRow(data);
    return s.sessions.length ? { timeZone: s.timeZone, anchorZone: s.anchorZone, sessions: s.sessions } : null;
  } catch (e) {
    // Let Next's own signals through (a prerender bail-out); anything else just hides the moon.
    unstable_rethrow(e);
    return null;
  }
});
