import { RiskSettingsPage } from "@/components/trading-settings/risk-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Risk · Settings" };

/** The lab's FTMO account at the fixture month's end balance (fixtures.md Derived line). */
const LAB_BALANCES = [{ id: "ftmo-100k", name: "FTMO 100k · Challenge", symbol: "$", balance: 110_554.45 }] as const;

export default function LabSettingsRisk() {
  return (
    <SettingsShell active="risk" title="Risk" description="Your risk rules for every account. A rule that is off is never applied." hideViewMode wide>
      <LabSettingsProvider>
        <RiskSettingsPage balances={LAB_BALANCES} />
      </LabSettingsProvider>
    </SettingsShell>
  );
}
