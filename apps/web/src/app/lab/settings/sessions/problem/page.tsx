import { SessionsSettingsPage } from "@/components/trading-settings/sessions-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Sessions & windows · Settings" };

export default function LabSettingsSessionsProblem() {
  return (
    <SettingsShell active="sessions" title="Sessions & windows" description="Your clock, your sessions and the execution windows inside them." hideViewMode wide>
      <LabSettingsProvider state="problem">
        <SessionsSettingsPage />
      </LabSettingsProvider>
    </SettingsShell>
  );
}
