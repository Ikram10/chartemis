import type { Metadata } from "next";
import { Suspense } from "react";
import { SettingsFrame } from "@/components/settings/settings-frame";
import { AppSettings } from "@/components/trading-settings/app-settings";
import { AppSettingsSkeleton } from "@/components/trading-settings/skeleton";
import { NewsSettingsPage } from "@/components/trading-settings/news-page";

export const metadata: Metadata = { title: "News · Settings" };

export default function NewsSettingsRoute() {
  return (
    <SettingsFrame active="news" title="News" description="What each economic release does to your trading." hideViewMode wide variant="app">
      <Suspense fallback={<AppSettingsSkeleton label="Loading your news rules…" />}>
        <AppSettings pathname="/settings/news">
          <NewsSettingsPage />
        </AppSettings>
      </Suspense>
    </SettingsFrame>
  );
}
