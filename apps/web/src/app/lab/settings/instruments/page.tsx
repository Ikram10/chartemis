import { InstrumentsSettingsPage } from "@/components/trading-settings/instruments-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Instruments · Settings" };

export default function LabSettingsInstruments() {
  return (
    <SettingsShell active="instruments" title="Instruments" description="What you trade, with each pip size and pip value." hideViewMode wide>
      <LabSettingsProvider>
        <InstrumentsSettingsPage showContractCheck />
      </LabSettingsProvider>
    </SettingsShell>
  );
}
