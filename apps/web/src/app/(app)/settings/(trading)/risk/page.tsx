import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { AppSettings } from "@/components/trading-settings/app-settings";
import { AppSettingsSkeleton } from "@/components/trading-settings/skeleton";
import { RiskSettingsPage } from "@/components/trading-settings/risk-page";
import { RiskCapTagCard, RiskCapTagSkeleton } from "@/components/trading-settings/risk-cap-tag-card";
import { summaryBalances } from "@/lib/settings/balances";

export const metadata: Metadata = { title: "Risk · Settings" };

const PATH = "/settings/risk";

/** The rail needs your balances; the form waits with it, behind one skeleton. */
async function RiskBody() {
  const balances = await summaryBalances(PATH);
  return (
    <AppSettings pathname={PATH}>
      <RiskSettingsPage balances={balances}>
        <Suspense fallback={<RiskCapTagSkeleton />}>
          <RiskCapTagCard />
        </Suspense>
      </RiskSettingsPage>
    </AppSettings>
  );
}

export default function RiskSettingsRoute() {
  return (
    <SettingsFrame active="risk" title="Risk" description="Your risk rules for every account. A rule that is off is never applied." hideViewMode wide variant="app">
      <Suspense fallback={<AppSettingsSkeleton label="Loading your risk rules…" />}>
        <RiskBody />
      </Suspense>
    </SettingsFrame>
  );
}
