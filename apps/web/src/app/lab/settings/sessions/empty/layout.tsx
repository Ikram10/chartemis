import type { ReactNode } from "react";
import { SessionSettingsProvider } from "@/components/shell/session-settings";

/** A new user's settings: no sessions saved yet, so the top bar shows no session moon, as in the real app. */
export default function NoSessionsLayout({ children }: { children: ReactNode }) {
  return <SessionSettingsProvider settings={null}>{children}</SessionSettingsProvider>;
}
