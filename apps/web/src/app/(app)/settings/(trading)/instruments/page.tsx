import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { AppSettings } from "@/components/trading-settings/app-settings";
import { AppSettingsSkeleton } from "@/components/trading-settings/skeleton";
import { InstrumentsSettingsPage } from "@/components/trading-settings/instruments-page";

export const metadata: Metadata = { title: "Instruments · Settings" };

export default function InstrumentsSettingsRoute() {
  return (
    <SettingsFrame active="instruments" title="Instruments" description="What you trade, with each pip size and pip value." hideViewMode wide variant="app">
      <Suspense fallback={<AppSettingsSkeleton label="Loading your instruments…" />}>
        <AppSettings pathname="/settings/instruments">
          <InstrumentsSettingsPage showContractCheck />
        </AppSettings>
      </Suspense>
    </SettingsFrame>
  );
}
