import { RiskSettingsPage } from "@/components/trading-settings/risk-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Risk · Settings" };

export default function LabSettingsRiskEmpty() {
  return (
    <SettingsShell active="risk" title="Risk" description="Your risk rules for every account. A rule that is off is never applied." hideViewMode>
      <LabSettingsProvider state="empty">
        <RiskSettingsPage />
      </LabSettingsProvider>
    </SettingsShell>
  );
}
