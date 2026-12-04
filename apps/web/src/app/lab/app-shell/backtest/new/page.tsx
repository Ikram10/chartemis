import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { autoAccount } from "@/lib/backtest/auto-account";
import { newFormValues } from "@/lib/backtest/view";
import { LAB_BACKTEST, LAB_BT_BASE } from "@/lab/app-shell-backtest";
import { LabSessionForm } from "./lab-session-form";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** `?accounts=none` (Q195): no backtest account yet, so Save makes "Backtest · 100,000 USD". */
async function Form({ searchParams }: { searchParams: Search }) {
  const none = (await searchParams).accounts === "none";
  const data = none ? { ...LAB_BACKTEST, accounts: [], sessions: [] } : LAB_BACKTEST;
  return (
    <LabSessionForm
      initial={newFormValues(data, "2026-12-02")}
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
