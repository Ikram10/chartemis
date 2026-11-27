import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UnitControl } from "@/components/accounts/header-controls";
import { AppAddTrade } from "@/components/entry/app-add-trade";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { loadEntryContext } from "@/lib/trades/data";

/** Add trade (Phase 4B-i): the approved form on the user's own accounts, instruments, models and settings. */
export const metadata: Metadata = { title: "Add trade" };

export default function AddTradePage() {
  return (
    <AppShell active={null} variant="app">
      <div className="flex flex-col gap-6">
        <PageHeader title="Add trade" soon dateRange="" account={null} viewMode={<UnitControl pathname="/add-trade" />} />
        <Suspense fallback={<div aria-hidden className="card-surface h-96" />}>
          <Form />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Form() {
  const { selectedAccountId, hasSettings, ...context } = await loadEntryContext("/add-trade");
  // One next step when something the form needs is missing.
  const missing = !context.accounts.length
    ? { text: "Add an account first: every trade belongs to one.", href: "/settings/accounts/add", action: "Add an account" }
    : !context.instruments.length
      ? { text: "Add the pairs you trade first, with their pip size and value.", href: "/settings/instruments", action: "Add instruments" }
      : !hasSettings
        ? { text: "Set your time zone and sessions first, so the times you type are read right.", href: "/settings/sessions", action: "Set up sessions" }
        : null;
  if (missing) {
    return (
      <div className="card-surface flex flex-col items-start gap-3 p-6">
        <p className="type-body text-muted-foreground">{missing.text}</p>
        <Link href={missing.href as Route} className={buttonVariants()}>
          {missing.action}
        </Link>
      </div>
    );
  }
  return <AppAddTrade context={context} accountId={selectedAccountId} />;
}
