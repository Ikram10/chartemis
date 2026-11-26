import type { ReactNode } from "react";
import { AppSettingsRoot } from "@/components/trading-settings/app-provider";
import { loadSettingsInit } from "@/lib/settings/data";

/**
 * Risk, Sessions & windows, News and Instruments: one read and one store for the four pages, so
 * moving between them keeps your edits and revs (the lab shares one store the same way).
 */
export default function TradingSettingsLayout({ children }: { children: ReactNode }) {
  return <AppSettingsRoot data={loadSettingsInit()}>{children}</AppSettingsRoot>;
}
