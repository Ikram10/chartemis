import type { ReactNode } from "react";
import { Suspense } from "react";
import { AddFlowLoader } from "@/components/accounts/add-flow/app-loader";
import { FormSkeleton } from "@/components/accounts/skeletons";
import { SettingsFrame } from "@/components/settings/settings-frame";

/** Promote (D2): the next stage, prefilled from the account. Create also archives the old account. */
export default function PromoteLayout({ params, children }: { params: Promise<{ account: string }>; children: ReactNode }) {
  return (
    <SettingsFrame active="accounts" hideViewMode wide title="Promote account" description="The next stage, prefilled from this account. Check it, then create it." variant="app">
      <Suspense fallback={<FormSkeleton />}>
        <PromoteFlow params={params}>{children}</PromoteFlow>
      </Suspense>
    </SettingsFrame>
  );
}

async function PromoteFlow({ params, children }: { params: Promise<{ account: string }>; children: ReactNode }) {
  const { account } = await params;
  return (
    <AddFlowLoader mode="promote" accountId={account}>
      {children}
    </AddFlowLoader>
  );
}
