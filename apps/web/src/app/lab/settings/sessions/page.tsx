import { Suspense } from "react";
import { SessionsSettingsPage } from "@/components/trading-settings/sessions-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabRiskScenarioProvider } from "@/lab/risk-scenarios";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "Sessions & windows · Settings" };

type Search = Promise<{ scenario?: string | string[] }>;

/** `?scenario=elsewhere`: the S4 Risk preview's cross-page problem, on its own fixture store. */
async function Body({ searchParams }: { searchParams: Search }) {
  const { scenario } = await searchParams;
  return scenario === "elsewhere" ? (
    <LabRiskScenarioProvider scenario="elsewhere">
      <SessionsSettingsPage />
    </LabRiskScenarioProvider>
  ) : (
    <LabSettingsProvider>
      <SessionsSettingsPage />
    </LabSettingsProvider>
  );
}

export default function LabSettingsSessions({ searchParams }: { searchParams: Search }) {
  return (
    <SettingsShell active="sessions" title="Sessions & windows" description="Your clock, your sessions and the execution windows inside them." hideViewMode wide>
      <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading your sessions</span></div>}>
        <Body searchParams={searchParams} />
      </Suspense>
    </SettingsShell>
  );
}
