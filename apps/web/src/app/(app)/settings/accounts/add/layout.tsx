import type { ReactNode } from "react";
import { Suspense } from "react";
import { AddFlowLoader } from "@/components/accounts/add-flow/app-loader";
import { FormSkeleton } from "@/components/accounts/skeletons";
import { SettingsFrame } from "@/components/settings/settings-frame";

/** Add account in three steps (3R-ii-b): one store for the steps, so Back keeps what you typed. */
export default function AddAccountLayout({ children }: { children: ReactNode }) {
  return (
    <SettingsFrame active="accounts" hideViewMode wide title="Add account" description="Start from a blueprint, set the size, then check the rules." variant="app">
      <Suspense fallback={<FormSkeleton />}>
        <AddFlowLoader mode="add">{children}</AddFlowLoader>
      </Suspense>
    </SettingsFrame>
  );
}
