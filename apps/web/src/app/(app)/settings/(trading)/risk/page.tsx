import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { AppSettings } from "@/components/trading-settings/app-settings";
import { AppSettingsSkeleton } from "@/components/trading-settings/skeleton";
import { RiskSettingsPage } from "@/components/trading-settings/risk-page";
import { RiskCapTagCard, RiskCapTagSkeleton } from "@/components/trading-settings/risk-cap-tag-card";

export const metadata: Metadata = { title: "Risk · Settings" };

export default function RiskSettingsRoute() {
  return (
    <SettingsFrame active="risk" title="Risk" description="Your risk rules for every account. A rule that is off is never applied." hideViewMode variant="app">
      <Suspense fallback={<AppSettingsSkeleton label="Loading your risk rules…" />}>
        <AppSettings pathname="/settings/risk">
          <RiskSettingsPage />
        </AppSettings>
      </Suspense>
      <Suspense fallback={<RiskCapTagSkeleton />}>
        <RiskCapTagCard />
      </Suspense>
    </SettingsFrame>
  );
}
