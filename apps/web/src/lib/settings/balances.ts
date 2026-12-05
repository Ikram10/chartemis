import "server-only";
import { unstable_rethrow } from "next/navigation";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { challengeViewsFor } from "@/lib/dashboard/views";
import type { SummaryBalance } from "./risk-summary";

/**
 * Your selected live accounts' balances now, for the Risk page's summary rail (V1.1 P1-2). Null when
 * they can't be read: the rail then shows an example balance, labelled as one, never a wrong figure.
 */
export async function summaryBalances(pathname: string): Promise<SummaryBalance[] | null> {
  try {
    const views = await challengeViewsFor(pathname);
    if (!views) return null;
    return views.map(({ account, view }) => ({ id: account.id, name: account.name, symbol: CURRENCY_SYMBOL[account.currency], balance: view.balance }));
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}
