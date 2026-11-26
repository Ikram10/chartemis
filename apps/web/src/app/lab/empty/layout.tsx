import type { ReactNode } from "react";
import { SessionSettingsProvider } from "@/components/shell/session-settings";

/** A brand-new account: no sessions saved yet, so the top bar shows no session moon, as in the real app. */
export default function NoSessionsLayout({ children }: { children: ReactNode }) {
  return <SessionSettingsProvider settings={null}>{children}</SessionSettingsProvider>;
}
