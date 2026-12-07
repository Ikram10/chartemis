import { dateKeyIn } from "@chartemis/core";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { BacktestFrame } from "@/components/backtest/backtest-frame";
import { SessionForm } from "@/components/backtest/session-form";
import { EmptyState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { loadAccounts, loadAccountTypes } from "@/lib/accounts/data";
import { saveSession } from "@/lib/backtest/actions";
import { autoAccountFor } from "@/lib/backtest/auto-account";
import { loadBacktest } from "@/lib/backtest/data";
import { newFormValues } from "@/lib/backtest/view";

export const metadata: Metadata = { title: "New session · Backtesting" };

/**
 * New session (Phase 6B): prefilled from your last session; one id per form, so a retry saves once. With
 * no active backtest account, it shows the one Save makes (Q195) in place of the account picker.
 */
export default function NewSessionRoute() {
  return (
    <BacktestFrame title="New session" active="session" unit={false}>
      <Suspense fallback={<div aria-busy className="card-surface h-[640px] w-full max-w-[720px]"><span className="sr-only">Loading the form</span></div>}>
        <Form />
      </Suspense>
    </BacktestFrame>
  );
}

async function Form() {
  await connection();
  const data = await loadBacktest("/backtest/new");
  const accounts = data.accounts.filter((a) => a.active);
  const models = data.models.filter((m) => !m.archived);
  // Q195: the account Save would make, named and in the currency `saveSession` will use.
  const auto = accounts.length ? null : autoAccountFor(...(await Promise.all([loadAccounts(), loadAccountTypes()])));
  if (!models.length)
    return (
      <EmptyState
        title="Add a model first"
        description="A session replays one of your models, and its trades are graded on that model's rules."
        action={
          <Link href={"/models" as Route} className={buttonVariants()}>
            Go to Models
          </Link>
        }
      />
    );
  return (
    <SessionForm
      mode="new"
      id={crypto.randomUUID()}
      rev={0}
      initial={newFormValues(data, dateKeyIn(new Date(), data.timeZone))}
      accounts={accounts}
      models={models}
      locked={false}
      yourRiskPct={data.yourRiskPct}
      instruments={data.instruments}
      yourZone={data.timeZone}
      cancelHref="/backtest"
      save={saveSession}
      doneBase="/backtest"
      autoAccount={auto}
    />
  );
}
