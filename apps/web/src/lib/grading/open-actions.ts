"use server";

import { unstable_rethrow } from "next/navigation";
import { requireUser } from "@/lib/auth/user";
import { isUuid } from "@/lib/trades/input";
import { loadGradingData, type LiveGradingData } from "./data";
import { initialHideResults } from "./preference";

export type OpenTradeResult =
  | { readonly ok: true; readonly data: LiveGradingData; readonly hideResults: boolean }
  | { readonly ok: false; readonly message: string; readonly retry: boolean };

/** One live trade of yours that the queue didn't bring: older than your recent grades, or on an account that isn't selected. */
export async function openTradeForGrading(id: unknown): Promise<OpenTradeResult> {
  await requireUser("/grade");
  if (!isUuid(id)) return { ok: false, message: "It may have been removed.", retry: false };
  try {
    const [data, hideResults] = await Promise.all([loadGradingData(id), initialHideResults()]);
    const trade = data.trades[id];
    if (trade?.backtest) return { ok: false, message: "It is on a backtest account. Grade it from its session under Backtesting.", retry: false };
    if (trade) return { ok: true, data, hideResults };
    return { ok: false, message: data.needPipValue ? "It waits for a pip value in its account's currency (Settings → Instruments)." : "It may be removed, missed or still open.", retry: false };
  } catch (error) {
    unstable_rethrow(error);
    return { ok: false, message: "The trade couldn't be read just now.", retry: true };
  }
}
