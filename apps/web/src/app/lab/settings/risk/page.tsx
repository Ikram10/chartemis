import { Suspense } from "react";
import { RiskSettingsPage } from "@/components/trading-settings/risk-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { isRiskScenario, LAB_RISK_BALANCES, LAB_RISK_TWO_BALANCES } from "@/lab/risk-scenario-data";
import { LabRiskScenarioProvider } from "@/lab/risk-scenarios";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Risk · Settings" };

type Search = Promise<{ scenario?: string | string[] }>;

/** `?scenario=` (slow, failed, conflict, accounts, elsewhere): the S4 preview's save states on their own fixture store. */
async function Body({ searchParams }: { searchParams: Search }) {
  const { scenario } = await searchParams;
  return isRiskScenario(scenario) ? (
    <LabRiskScenarioProvider scenario={scenario}>
      <RiskSettingsPage balances={scenario === "accounts" ? LAB_RISK_TWO_BALANCES : LAB_RISK_BALANCES} />
    </LabRiskScenarioProvider>
  ) : (
    <LabSettingsProvider>
      <RiskSettingsPage balances={LAB_RISK_BALANCES} />
    </LabSettingsProvider>
  );
}

/** Risk on the lab's shared settings store. */
export default function LabSettingsRisk({ searchParams }: { searchParams: Search }) {
  return (
    <SettingsShell active="risk" title="Risk" description="Your risk rules for every account. A rule that is off is never applied." labLinks={{ sessions: "/lab/settings/sessions?design=premium&scenario=elsewhere" }} hideViewMode wide>
      <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading your risk rules</span></div>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </SettingsShell>
  );
}
