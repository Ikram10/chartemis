import { RiskSettingsPage } from "@/components/trading-settings/risk-page";
import { LabPremiumWideSettingsShell } from "@/lab/premium-wide-settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Risk · Settings" };

export default function LabSettingsRiskEmpty() {
  return (
    // The S4 preview is wide like the populated and live routes; the legacy empty route stays narrow.
    <LabPremiumWideSettingsShell active="risk" title="Risk" description="Your risk rules for every account. A rule that is off is never applied." hideViewMode>
      <LabSettingsProvider state="empty">
        <RiskSettingsPage />
      </LabSettingsProvider>
    </LabPremiumWideSettingsShell>
  );
}
