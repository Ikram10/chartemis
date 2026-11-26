import { NewsSettingsPage } from "@/components/trading-settings/news-page";
import { SettingsShell } from "@/components/settings/settings-shell";
import { LabSettingsProvider } from "@/lab/trading-settings-lab";

export const metadata = { title: "News · Settings" };

export default function LabSettingsNews() {
  return (
    <SettingsShell active="news" title="News" description="What each economic release does to your trading." hideViewMode wide>
      <LabSettingsProvider>
        <NewsSettingsPage />
      </LabSettingsProvider>
    </SettingsShell>
  );
}
