import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { autoAccount } from "@/lib/backtest/auto-account";
import { formValuesOf, newFormValues } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSessionForm } from "./lab-session-form";

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * `?accounts=none` (Q195): no backtest account yet, so Save makes "Backtest · 100,000 USD".
 * `?accounts=gbp` (V1.2 P0-4): the backtest account is in GBP while the instruments are valued in USD,
 * so the form asks for a USD rate. `?accounts=gbp-locked`: the same session once it has trades, its
 * rate (1 USD = 0.79 GBP) shown as text, locked.
 */
async function Form({ searchParams }: { searchParams: Search }) {
  const which = (await searchParams).accounts;
  const none = which === "none";
  const locked = which === "gbp-locked";
  const gbp = which === "gbp" || locked;
  const data = none
    ? { ...LAB_BACKTEST, accounts: [], sessions: [] }
    : gbp
      ? { ...LAB_BACKTEST, accounts: LAB_BACKTEST.accounts.map((a) => ({ ...a, currency: "GBP" })), sessions: LAB_BACKTEST.sessions.map((s) => ({ ...s, accountCurrency: "GBP", fxRates: { USD: 0.79 } })) }
      : LAB_BACKTEST;
  return (
    <LabSessionForm
      initial={locked ? formValuesOf(data.sessions[0]!) : newFormValues(data, "2026-12-02")}
      locked={locked}
      accounts={data.accounts}
      models={data.models}
      yourRiskPct={data.yourRiskPct}
      instruments={data.instruments}
      autoAccount={none ? autoAccount(["FTMO 100k"], "USD") : null}
    />
  );
}

/** New session (6B-i) on the lab's data: prefilled from the last session; nothing is saved. */
export default function LabAppShellNewSession({ searchParams }: { searchParams: Search }) {
  return (
    <BacktestFrame title="New session" active="session" unit={false} base={LAB_BT_BASE}>
      <Suspense fallback={<div aria-busy className="card-surface h-[640px] w-full max-w-[720px]"><span className="sr-only">Loading the form</span></div>}>
        <Form searchParams={searchParams} />
      </Suspense>
    </BacktestFrame>
  );
}
