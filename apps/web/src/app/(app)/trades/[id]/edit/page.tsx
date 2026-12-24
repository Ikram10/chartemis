import { PanelSkeleton } from "@/components/states";
import { Pencil } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "@/components/ui/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { UnitControl } from "@/components/accounts/header-controls";
import { AppEditTrade } from "@/components/entry/app-edit-trade";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { loadEntryContext } from "@/lib/trades/data";
import { formOfTrade, NOT_EDITABLE_WORDS } from "@/lib/trades/edit";
import { isUuid } from "@/lib/trades/input";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Edit trade" };

/** Edit a live trade you typed (roadmap P0-1, 9 Dec 2026): Add trade's form, filled from the trade. */
export default function EditTradePage({ params }: PageProps<"/trades/[id]/edit">) {
  return (
    <AppShell active="trades" variant="app" width="form">
      <div className="flex flex-col gap-6">
        <Suspense fallback={<PanelSkeleton shape="form" className="h-96" />}>
          <Form params={params} />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Form({ params }: { params: PageProps<"/trades/[id]/edit">["params"] }) {
  const id = (await params).id;
  if (!isUuid(id)) notFound();
  const pathname = `/trades/${id}/edit`;
  const { selectedAccountId: _selected, hasSettings, ...context } = await loadEntryContext(pathname);
  const supabase = await createClient();
  const [t, legs, review] = await Promise.all([
    supabase.from("trades").select("id, rev, account_id, instrument_id, model_id, discretionary, direction, trade_type, source, backtest_session_id, no_stop, stop, target, entry, opened_at, archived_at").eq("id", id).maybeSingle(),
    supabase.from("trade_legs").select("side, at, price, lots, commission, swap, sort").eq("trade_id", id).order("sort").order("at").limit(100),
    supabase.from("trade_reviews").select("trade_id", { count: "exact", head: true }).eq("trade_id", id),
  ]);
  if (t.error || legs.error || review.error) throw new Error("Could not read this trade");
  const row = t.data;
  if (!row || row.archived_at) notFound();
  const back = `/trades/${id}`;
  const header = <PageHeader title="Edit trade" icon={<Pencil />} soon dateRange="" account={null} viewMode={<UnitControl pathname={pathname} />} />;
  const stop = (text: string) => (
    <>
      {header}
      <div className="card-surface flex flex-col items-start gap-3 p-6">
        <p className="type-body text-muted-foreground">{text}</p>
        <Link href={back as Route} className={buttonVariants({ variant: "secondary" })}>
          Back to the trade
        </Link>
      </div>
    </>
  );
  if (!hasSettings) return stop("Set your time zone and sessions first, so the times you type are read right.");
  if (!context.accounts.some((a) => a.id === row.account_id)) return stop("This trade's account is archived. Restore it to change its trades.");
  const result = formOfTrade(row, legs.data ?? [], context.settings.timeZone);
  if (!result.ok) return stop(NOT_EDITABLE_WORDS[result.reason]);
  return (
    <>
      {header}
      {(review.count ?? 0) > 0 ? (
        // The grade keeps the figures it was graded on (non-negotiable 3), so a changed trade needs grading again.
        <p className="type-body text-muted-foreground">This trade is graded. Its grade keeps the figures it was graded on: grade it again after you save, so the grade matches.</p>
      ) : null}
      <AppEditTrade id={id} rev={row.rev} initial={result.form} context={{ ...context, backHref: back, lastTrade: null }} graded={(review.count ?? 0) > 0} />
    </>
  );
}
