import { RulesFees } from "@/components/settings/pages";
import { SettingsShell } from "@/components/settings/settings-shell";

export default function LabSettingsRulesFees() {
  return (
    <SettingsShell active="rules-fees" title="Rules & Fees" description="Default take profit and stop loss, and the commissions applied to your trades." wide>
      <RulesFees tab="commissions" addOpen />
    </SettingsShell>
  );
}
