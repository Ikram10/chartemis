import { Suspense } from "react";
import { AccountSelector } from "@/components/accounts/account-selector";
import { SelectorSkeleton } from "@/components/accounts/skeletons";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { selectAccounts } from "@/lib/accounts/actions";
import { loadSelection } from "@/lib/accounts/data";
import { loadForUser } from "@/lib/auth/user";

/**
 * The page header's account selector and unit switch for the signed-in pages (design-direction
 * §2.1). Each streams in behind a placeholder of its own size; both share one sign-in check and one
 * accounts fetch per request.
 */

const selection = async (pathname: string) => (await loadForUser(pathname, loadSelection)).data;

export const currenciesOf = (accounts: readonly { currency: string }[]) => [...new Set(accounts.map((a) => a.currency))] as ("USD" | "GBP" | "EUR")[];

async function Selector({ pathname }: { pathname: string }) {
  // Live accounts only: backtest data lives under Backtesting (V1.2 P0-1).
  const { liveAccounts, value } = await selection(pathname);
  if (!liveAccounts.length) return null;
  return <AccountSelector accounts={liveAccounts.map(({ id, name, currency, status }) => ({ id, name, currency, status }))} value={value} onApply={selectAccounts} />;
}

async function UnitSwitch({ pathname }: { pathname: string }) {
  const { selection: selected } = await selection(pathname);
  return <ViewModeSwitch currency={selected.currency} currencies={currenciesOf(selected.accounts)} />;
}

export function AccountControl({ pathname }: { pathname: string }) {
  return (
    <Suspense fallback={<SelectorSkeleton />}>
      <Selector pathname={pathname} />
    </Suspense>
  );
}

export function UnitControl({ pathname }: { pathname: string }) {
  return (
    <Suspense fallback={<ViewModeSwitch />}>
      <UnitSwitch pathname={pathname} />
    </Suspense>
  );
}
