import { PanelSkeleton } from "@/components/states";
import { Upload } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "@/components/ui/link";
import { Suspense } from "react";
import { UnitControl } from "@/components/accounts/header-controls";
import { AppImport } from "@/components/entry/app-import";
import { ImportHistoryList } from "@/components/settings/import-history-list";
import { AppShell } from "@/components/shell/app-shell";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { loadImports } from "@/lib/imports/data";
import { loadTradingSettings, settingsOrEmpty } from "@/lib/settings/data";
import { loadEntryContext } from "@/lib/trades/data";

/** Import (Phase 4B-ii): a cTrader history export into one of the user's accounts. */
export const metadata: Metadata = { title: "Import trades" };

export default function ImportPage({ searchParams }: PageProps<"/import">) {
  return (
    <AppShell active={null} variant="app" width="form">
      <div className="flex flex-col gap-6">
        <PageHeader title="Import trades" icon={<Upload />} soon dateRange="" account={null} viewMode={<UnitControl pathname="/import" />} />
        <Suspense fallback={<PanelSkeleton shape="form" className="h-64" />}>
          <Body searchParams={searchParams} />
        </Suspense>
        <Suspense fallback={null}>
          <PastImports />
        </Suspense>
      </div>
    </AppShell>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/import">["searchParams"] }) {
  const [{ accounts, instruments, hasSettings, settings, selectedAccountId, sessions, newSessionHref }, query] = await Promise.all([loadEntryContext("/import"), searchParams]);
  // From a session's page (`?session=`): the import starts on its account and session.
  const session = typeof query.session === "string" ? sessions?.find((x) => x.id === query.session) : undefined;
  const missing = !accounts.length
    ? { text: "Add an account first: every trade belongs to one.", href: "/settings/accounts/add", action: "Add an account" }
    : !instruments.length
      ? { text: "Add the pairs you trade first, so the file's symbols can be matched.", href: "/settings/instruments", action: "Add instruments" }
      : !hasSettings
        ? { text: "Set your time zone and sessions first, so the file's times are shown in your time.", href: "/settings/sessions", action: "Set up sessions" }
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
  return (
    <AppImport
      accounts={accounts.map((a) => ({ id: a.id, label: a.label, backtest: a.backtest }))}
      accountId={session?.accountId ?? selectedAccountId}
      zone={settings.timeZone}
      sessions={sessions}
      sessionId={session?.id ?? null}
      newSessionHref={newSessionHref}
    />
  );
}

/** Every past import, newest first, with Undo on the newest (was Settings → Import history). Nothing before the first one. */
async function PastImports() {
  const [rows, saved] = await Promise.all([loadImports("/import"), loadTradingSettings("/import")]);
  if (!rows.length) return null;
  return (
    <section aria-labelledby="import-history" className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 id="import-history" className="type-card-title">
          Import history
        </h2>
        <p className="type-label text-muted-foreground">Newest first. Only the newest import can be undone, so later imports never lose what they built on.</p>
      </div>
      <ImportHistoryList rows={rows} timeZone={settingsOrEmpty(saved).timeZone} />
    </section>
  );
}
