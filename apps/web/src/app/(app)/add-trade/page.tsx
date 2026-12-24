import { PanelSkeleton } from "@/components/states";
import { Plus } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "@/components/ui/link";
import { Suspense } from "react";
import { UnitControl } from "@/components/accounts/header-controls";
import { AppAddTrade } from "@/components/entry/app-add-trade";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { loadEntryContext } from "@/lib/trades/data";
import { loadEntryHelpers } from "@/lib/trades/sizing";
import { sessionNextDate } from "@/lib/backtest/market-day";
import { createClient } from "@/lib/supabase/server";
import { dateKeyIn } from "@chartemis/core";

/** Add trade (Phase 4B-i): the approved form on the user's own accounts, instruments, models and settings. */
export const metadata: Metadata = { title: "Add trade" };

export default function AddTradePage({ searchParams }: PageProps<"/add-trade">) {
  return (
    <AppShell active={null} variant="app" width="form">
      <div className="flex flex-col gap-6">
        <PageHeader title="Add trade" icon={<Plus />} soon dateRange="" account={null} viewMode={<UnitControl pathname="/add-trade" />} />
        <Suspense fallback={<PanelSkeleton shape="form" className="h-96" />}>
          <Form searchParams={searchParams} />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/add-trade">["searchParams"] }) {
  const [{ selectedAccountId, hasSettings, ...base }, query, helpers] = await Promise.all([loadEntryContext("/add-trade"), searchParams, loadEntryHelpers("/add-trade")]);
  const context = { ...base, sizing: helpers.sizing ?? undefined, lastTrade: helpers.lastTrade };
  // From a session's page (`?session=`): the form starts on its account, session and model.
  const session = typeof query.session === "string" ? context.sessions?.find((x) => x.id === query.session) : undefined;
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
  return session ? (
    <AppAddTrade
      context={{ ...context, backHref: `/backtest/${session.id}` }}
      accountId={session.accountId}
      session={{ id: session.id, modelId: session.modelId, startDate: await sessionStartDate(session.id, session.range?.from ?? null, context.settings.timeZone) }}
    />
  ) : (
    <AppAddTrade context={context} accountId={selectedAccountId} />
  );
}

/** The session's next market day after its latest trade, in your zone (V1.2 P2-b); its first date when it has none. A failed read leaves the date blank. */
async function sessionStartDate(sessionId: string, rangeFrom: string | null, timeZone: string): Promise<string | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("trades").select("opened_at").eq("backtest_session_id", sessionId).is("archived_at", null).not("opened_at", "is", null).order("opened_at", { ascending: false }).limit(1);
  if (error) return undefined;
  const last = data?.[0]?.opened_at;
  if (!last && !rangeFrom) return undefined;
  return sessionNextDate(last ? dateKeyIn(new Date(last), timeZone) : null, rangeFrom ?? "");
}
