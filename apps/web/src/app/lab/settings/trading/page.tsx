import { TradingSettings } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsTrading() {
  return (
    <SettingsShell active="trading" title="Trading" description="What you trade and when a trade counts as breakeven.">
      <TradingSettings />
    </SettingsShell>
  );
}
