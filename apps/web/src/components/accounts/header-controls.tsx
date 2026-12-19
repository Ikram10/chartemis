import { Suspense, type ReactNode } from "react";
import { CurrencyProvider } from "@/components/currency-context";
import { StepsProvider } from "@/components/steps-context";
import { AccountSelector } from "@/components/accounts/account-selector";
import { EmptyHeaderAccount } from "@/components/shell/header-account-slot";
import { SelectorSkeleton } from "@/components/accounts/skeletons";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { selectAccounts } from "@/lib/accounts/actions";
import { loadSelection, readAccountTypes } from "@/lib/accounts/data";
import type { Currency } from "@/lib/accounts/model";
import { loadForUser } from "@/lib/auth/user";
import { loadDataset } from "@/lib/analytics/dataset";
import { mixedStepsReason, pageSteps, type PageSteps } from "@/lib/steps";
import { unstable_rethrow } from "next/navigation";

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
  if (!liveAccounts.length) return <EmptyHeaderAccount />;
  const types = new Map((await readAccountTypes()).map((type) => [type.id, type.name]));
  const accounts = liveAccounts.map(({ id, name, currency, status, stage, typeId, initialBalance, baseBalance }) => ({
    id, name, currency, status, stage, initialBalance, baseBalance, typeLabel: types.get(typeId),
  }));
  return <AccountSelector placement="header" accounts={accounts} value={value} onApply={selectAccounts} />;
}

/** The page's price steps from its trades (one dataset read per request, shared with the page); pips if it can't be read. */
async function stepsFor(pathname: string): Promise<PageSteps | undefined> {
  try {
    return pageSteps((await loadDataset(pathname)).trades);
  } catch (e) {
    unstable_rethrow(e);
    return undefined;
  }
}

/** The selected accounts' currency (cached per request); null if selection can't be read. */
async function currencyFor(pathname: string): Promise<Currency | "mixed" | null> {
  try {
    return (await selection(pathname)).selection.currency;
  } catch (e) {
    unstable_rethrow(e);
    return null;
  }
}

/** Hands the page's price steps and account currency to the figures inside (V1.2 P2-a, P0-3). */
export async function WithSteps({ pathname, children, notice = false }: { pathname: string; children: ReactNode; /** Says above the figures why the pips view is off (the switch's reason is on hover only). */ notice?: boolean }) {
  const [steps, currency] = await Promise.all([stepsFor(pathname), currencyFor(pathname)]);
  const inner = steps ? (
    <StepsProvider value={steps}>
      {notice && steps.step === null ? (
        <p className="type-label mb-2 text-muted-foreground" role="note">
          Pips view is off: {mixedStepsReason(steps)}. Figures read in R.
        </p>
      ) : null}
      {children}
    </StepsProvider>
  ) : (
    children
  );
  return <CurrencyProvider value={currency}>{inner}</CurrencyProvider>;
}

async function UnitSwitch({ pathname, withSteps }: { pathname: string; withSteps: boolean }) {
  const [{ selection: selected }, steps] = await Promise.all([selection(pathname), withSteps ? stepsFor(pathname) : undefined]);
  return <ViewModeSwitch currency={selected.currency} percentOff={selected.currency === "mixed"} currencies={currenciesOf(selected.accounts)} steps={steps} />;
}

export function AccountControl({ pathname }: { pathname: string }) {
  return (
    <Suspense fallback={<SelectorSkeleton />}>
      <Selector pathname={pathname} />
    </Suspense>
  );
}

/**
 * `withSteps`: the page's figures come from the analytics dataset (Dashboard, Reports), so the pips
 * option follows its trades' price steps (V1.2 P2-a).
 */
export function UnitControl({ pathname, withSteps = false }: { pathname: string; withSteps?: boolean }) {
  return (
    <Suspense fallback={<ViewModeSwitch />}>
      <UnitSwitch pathname={pathname} withSteps={withSteps} />
    </Suspense>
  );
}
