"use client";

import { DebriefPanel } from "@/components/settings/debrief-panel";
import { SettingsShell } from "@/components/settings/settings-shell";
import { SAMPLE_LINES, SAMPLE_REQUEST } from "@/lab/debrief-sample";

export default function LabSettingsDebrief() {
  return (
    <SettingsShell active="debrief" title="Debrief" description="Saved in this browser as you go." hideViewMode>
      <DebriefPanel sample={{ request: SAMPLE_REQUEST, lines: SAMPLE_LINES }} />
    </SettingsShell>
  );
}
