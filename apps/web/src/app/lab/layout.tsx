import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LabRouteProvider } from "@/components/shell/lab-route";
import { SessionSettingsProvider } from "@/components/shell/session-settings";
import { StreakProvider } from "@/components/shell/streak-indicator";
import { LabDesign } from "@/lab/design-switch";
import { DEFAULT_QUEUE, PRACTICE_QUEUE } from "@/lab/grading-lab";
import { LabPendingGradeProvider } from "@/lab/pending-grade";
import { progressSummary } from "@/lab/progress-data";
import { isLabEnabled } from "@/lib/auth/access";
import { LAB_SETTINGS } from "@/lab/trading-settings";

export const metadata: Metadata = { title: "Design lab · Chartemis", robots: { index: false } };

/**
 * The design lab: fixture data only, no database. Open on localhost and Vercel previews;
 * it does not exist on the production site.
 */
export default function LabLayout({ children }: LayoutProps<"/lab">) {
  if (!isLabEnabled()) notFound();
  // The fixture month is Ikram's, so the lab's session moon reads his London/NY FX sessions.
  const { timeZone, anchorZone, sessions } = LAB_SETTINGS;
  const { streak } = progressSummary();
  return (
    <LabRouteProvider>
      <SessionSettingsProvider settings={{ timeZone, anchorZone, sessions }}>
        <LabDesign />
        <LabPendingGradeProvider defaultCount={DEFAULT_QUEUE.length} practiceCount={PRACTICE_QUEUE.length}>
          {/* The boundary lets Next rebuild a lab page with an address part after a save clears the cache; without it, a 500. */}
          <StreakProvider streak={{ ...streak, href: "/lab/progress" }}>
            <Suspense>{children}</Suspense>
          </StreakProvider>
        </LabPendingGradeProvider>
      </SessionSettingsProvider>
    </LabRouteProvider>
  );
}
