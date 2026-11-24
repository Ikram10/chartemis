import { Suspense } from "react";
import { HomeHeader, HomeNextStep } from "@/components/home-next-step";
import { AppShell } from "@/components/shell/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { loadAccounts } from "@/lib/accounts/data";
import { requireUser } from "@/lib/auth/user";

/** The signed-in home: the Dashboard's empty state until trades exist. */
export default function HomePage() {
  return (
    <AppShell active="dashboard" variant="app">
      <div className="flex flex-col gap-6">
        <HomeHeader />
        <section aria-label="Getting started" className="card-surface">
          <Suspense fallback={<Skeleton className="m-5 h-40" />}>
            <NextStep />
          </Suspense>
        </section>
      </div>
    </AppShell>
  );
}

async function NextStep() {
  await requireUser("/");
  const accounts = await loadAccounts();
  return <HomeNextStep activeAccounts={accounts.filter((a) => a.status === "active").length} totalAccounts={accounts.length} />;
}
