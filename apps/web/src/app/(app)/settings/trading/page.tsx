import { redirect } from "next/navigation";

/** Breakeven moved onto each account (design plan step 4, 26 Dec 2026): an old link opens Accounts. */
export default function TradingPage(): never {
  redirect("/settings/accounts");
}
