import type { ReactNode } from "react";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabAddFlowProvider } from "@/lab/accounts-flow-lab";

/** Add account in three steps (3R-ii-b): one store for the steps, so Back keeps what you typed. */
export default function LabAddAccountLayout({ children }: { children: ReactNode }) {
  return (
    <SettingsShell active="accounts" hideViewMode wide title="Add account" description="Start from a blueprint, set the size, then check the rules.">
      <LabAddFlowProvider>{children}</LabAddFlowProvider>
    </SettingsShell>
  );
}
