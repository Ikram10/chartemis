import Link from "next/link";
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
  const recovery = scenario === "elsewhere";
  const risk = "/lab/settings/risk?design=premium&scenario=elsewhere";
  return (
    <SettingsShell
      active="sessions"
      title="Sessions & windows"
      description="Your clock, your sessions and the execution windows inside them."
      labLinks={recovery ? { risk } : undefined}
      hideViewMode
      wide
    >
      {recovery ? (
        <LabRiskScenarioProvider scenario="elsewhere">
          <Link className="type-body inline-flex min-h-11 items-center self-start underline underline-offset-4" href={risk}>
            Back to Risk
          </Link>
          <SessionsSettingsPage />
        </LabRiskScenarioProvider>
      ) : (
        <LabSettingsProvider>
          <SessionsSettingsPage />
        </LabSettingsProvider>
      )}
    </SettingsShell>
  );
}

export default function LabSettingsSessions({ searchParams }: { searchParams: Search }) {
  return (
    <Suspense fallback={<div aria-busy className="card-surface h-[480px]"><span className="sr-only">Loading your sessions</span></div>}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}
