import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { AppSettings } from "@/components/trading-settings/app-settings";
import { AppSettingsSkeleton } from "@/components/trading-settings/skeleton";
import { SessionsSettingsPage } from "@/components/trading-settings/sessions-page";

export const metadata: Metadata = { title: "Sessions & windows · Settings" };

export default function SessionsSettingsRoute() {
  return (
    <SettingsFrame active="sessions" title="Sessions & windows" description="Your clock, your sessions and the execution windows inside them." hideViewMode wide variant="app">
      <Suspense fallback={<AppSettingsSkeleton label="Loading your sessions…" />}>
        <AppSettings pathname="/settings/sessions">
          <SessionsSettingsPage />
        </AppSettings>
      </Suspense>
    </SettingsFrame>
  );
}
