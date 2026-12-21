"use client";

import type { Route } from "next";
import type { ReactNode } from "react";
import { LAB_NOW } from "@/components/dashboard/dashboard-page";
import { SettingsFrame, type SettingsId } from "./settings-frame";

export type { SettingsId };

/** The lab's Settings pages: the shared frame on the lab's links and fixed clock. */
export function SettingsShell(props: { labLinks?: Partial<Record<SettingsId, Route>>; active: SettingsId; title: string; description: string; wide?: boolean; hideViewMode?: boolean; actions?: ReactNode; children: ReactNode }) {
  return <SettingsFrame {...props} variant="lab" now={LAB_NOW} />;
}
