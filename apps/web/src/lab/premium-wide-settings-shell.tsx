"use client";

import type { ComponentProps } from "react";
import { SettingsShell } from "@/components/settings/settings-shell";
import { useLabPremiumPreview } from "@/components/shell/use-premium-design";

/** A lab Settings page that is wide only in a premium preview (S4 Risk, empty state). */
export function LabPremiumWideSettingsShell(props: Omit<ComponentProps<typeof SettingsShell>, "wide">) {
  const premium = useLabPremiumPreview();
  return <SettingsShell {...props} wide={premium} />;
}
