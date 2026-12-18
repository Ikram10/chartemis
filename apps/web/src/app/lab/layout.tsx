import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SessionSettingsProvider } from "@/components/shell/session-settings";
import { StreakProvider } from "@/components/shell/streak-indicator";
import { LabDesign } from "@/lab/design-switch";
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
    <SessionSettingsProvider settings={{ timeZone, anchorZone, sessions }}>
      <LabDesign />
      <StreakProvider streak={{ ...streak, href: "/lab/progress" }}>{children}</StreakProvider>
    </SessionSettingsProvider>
  );
}
