import { InstrumentsSettingsPage } from "@/components/trading-settings/instruments-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Instruments, contract and costs open · Settings" };

/** V1.2 P0-2/P0-3: every row's Contract and costs open, so the panel can be captured. */
export default function LabSettingsInstrumentsOpen() {
  return (
    <SettingsShell active="instruments" title="Instruments" description="What you trade, with each step size, value, unit and costs." hideViewMode wide>
      <LabSettingsProvider>
        <InstrumentsSettingsPage openAll showContractCheck />
      </LabSettingsProvider>
    </SettingsShell>
  );
}
