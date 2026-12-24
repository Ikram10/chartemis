import { pairLabel } from "@/lib/format";
import "server-only";
import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import type { EntrySizing, LastTrade } from "@/components/entry/entry-context";
import { loadAccountTypes, loadSelection } from "@/lib/accounts/data";
import { backtestTypeIds } from "@/lib/accounts/selection";
import { equityEventsOf, reducedRiskAt } from "@/lib/grading/equity";
import { requireUser } from "@/lib/auth/user";
import { loadTradingSettings } from "@/lib/settings/data";
import { createClient } from "@/lib/supabase/server";
import { loadAccountTrades } from "./ledger";

/**
 * Add trade's helpers (V1.1 P1-4, P1-5): your risk % with each active account's balance now, for the
 * position-size helper, and your last live trade, for Duplicate last trade. Reads only; the page has
 * checked the user (loadEntryContext). A failed read leaves the helper out, never a wrong size.
 */
export const loadEntryHelpers = cache(async (pathname: string): Promise<{ sizing: EntrySizing | null; lastTrade: LastTrade | null }> => {
  // The sign-in check first, as loadEntryContext: no read beats its redirect.
  await requireUser(pathname);
  try {
    const [saved, { accounts }, types] = await Promise.all([loadTradingSettings(pathname), loadSelection(), loadAccountTypes()]);
    const backtestTypes = backtestTypeIds(types);
    const active = accounts.filter((a) => a.status === "active");
    const supabase = await createClient();
    const [ledgers, last] = await Promise.all([
      saved.settings ? loadAccountTrades(active, saved.settings.timeZone, new Date()) : Promise.resolve(new Map()),
      supabase
        .from("trades")
        .select("account_id, instrument_id, symbol, model_id, discretionary, direction, lots, commission, opened_at")
        // Duplicate last trade copies your last live trade, never a replayed one (V1.2 P0-1).
        .in("account_id", active.filter((a) => !backtestTypes.has(a.typeId)).map((a) => a.id))
        .is("archived_at", null)
        .eq("trade_type", "live")
        .order("opened_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const risk = saved.settings?.risk;
    // Only accounts whose ledger was read: never a size from the base balance after losses.
    const read = active.flatMap((a) => {
      const l = ledgers.get(a.id);
      return l ? [{ account: a, ledger: l }] : [];
    });
    const sizing: EntrySizing | null = risk
      ? {
          maxRiskPct: risk.maxRiskPct,
          discretionRiskPct: risk.discretionRiskPct,
          balances: Object.fromEntries(read.map(({ account, ledger }) => [account.id, ledger.ledger.balance])),
          reducedRiskPct: risk.drawdown?.reducedRiskPct ?? null,
          // As grading checks it: no drawdown cut on a backtest account (Q183).
          reduced: Object.fromEntries(
            read.map(({ account, ledger }) => [
              account.id,
              !backtestTypes.has(account.typeId) && reducedRiskAt(account.baseBalance, equityEventsOf(account.baseBalance, ledger.steps), Date.now() + 1, risk.drawdown),
            ]),
          ),
        }
      : null;
    const row = last.error ? null : last.data;
    const day = row ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: saved.settings?.timeZone ?? "UTC" }).format(new Date(row.opened_at)) : "";
    const lastTrade: LastTrade | null = row
      ? {
          accountId: row.account_id,
          pair: row.instrument_id,
          model: row.model_id,
          discretionary: row.discretionary,
          side: row.direction === "short" ? "Sell" : "Buy",
          lots: row.lots,
          commission: Number(row.commission) || 0,
          label: `${pairLabel(row.symbol)}, ${row.direction === "short" ? "short" : "long"}, ${day}`,
        }
      : null;
    return { sizing, lastTrade };
  } catch (e) {
    unstable_rethrow(e);
    return { sizing: null, lastTrade: null };
  }
});
