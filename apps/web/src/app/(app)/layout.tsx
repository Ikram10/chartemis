import { LiveNoteSaves } from "@/components/notebook/use-saved-doc";
import { LiveShellProvider } from "@/components/shell/use-premium-design";
import { LiveGradeProvider } from "@/components/shell/pending-grade";
import { loadPendingGradeCount } from "@/lib/grading/shell-count";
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
    <LiveShellProvider value>
      <LiveGradeProvider pending={loadPendingGradeCount()}>
        <SessionSettingsProvider settings={loadIndicatorSettings()}>
          <LiveNoteSaves>
            <StreakProvider streak={loadShellStreak()}>{children}</StreakProvider>
          </LiveNoteSaves>
        </SessionSettingsProvider>
      </LiveGradeProvider>
    </LiveShellProvider>
  );
}
