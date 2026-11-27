
import { FIXTURE_SECTIONS } from "@/lab/fixture-review";
import { formatUsd, MASK, useViewMode, valueIn, unitFor, type ViewMode } from "@/lib/view-mode";
import { STARTING_BALANCE } from "@/lab/fixtures";
import { amountsOf, type TradePageData } from "@/lab/trade-page-data";

export { formatLots, formatPips, formatPrice } from "./price-format";

/**
 * The trade's net result in the view mode. R needs a usable stop and % needs the account's
 * starting balance; when either is missing the reason is returned, never a blank.
 */
export function netIn(t: TradePageData, mode: ViewMode): { text: string; missing?: "r" | "balance" } {
  const amount = amountsOf(t);
  if ((mode === "r" || mode === "privacy") && !amount.hasR) return { text: "", missing: "r" };
  if (mode === "percent" && t.outsideMonth) return { text: "", missing: "balance" };
  const unit = unitFor(mode);
  return { text: unit.full(valueIn(amount, mode, { startingBalance: STARTING_BALANCE })) };
}

export const starName = (star: number) => FIXTURE_SECTIONS.find((s) => s.star === star);

/** Dollar amounts, masked in privacy mode (prices and lots stay: they are not money). */
export function useMoney() {
  const mode = useViewMode((s) => s.mode);
  return (value: number, options?: { signed?: boolean }) => (mode === "privacy" ? MASK : formatUsd(value, options));
}
