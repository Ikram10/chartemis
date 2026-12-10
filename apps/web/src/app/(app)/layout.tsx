import { SessionSettingsProvider } from "@/components/shell/session-settings";
import { StreakProvider } from "@/components/shell/streak-indicator";
import { loadShellStreak } from "@/lib/journal/data";
import { loadIndicatorSettings } from "@/lib/settings/data";

/**
 * The signed-in app's pages. The top bar's session moon reads the user's own sessions: the read
 * starts here and streams in behind the page (each page checks the user itself).
 */
export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionSettingsProvider settings={loadIndicatorSettings()}>
      <StreakProvider streak={loadShellStreak()}>{children}</StreakProvider>
    </SessionSettingsProvider>
  );
}
