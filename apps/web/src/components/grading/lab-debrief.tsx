"use client";

import { useMemo, type ReactNode } from "react";
import { SAMPLE_LINES, sampleAnswer } from "@/lab/debrief-sample";
import { useDebriefSettings } from "@/lib/ai/debrief-settings";
import { askLocalModel } from "@/lib/ai/local-model";
import type { DebriefSetup } from "./debrief-card";
import { GradingProvider, useGradingContext } from "./grading-context";

/** The Debrief preview: a sample answer, or the model on this PC once it is turned on in Settings → Debrief. */
export function LabDebrief({ children }: { children: ReactNode }) {
  const grading = useGradingContext();
  const settings = useDebriefSettings();
  const debrief = useMemo<DebriefSetup>(
    () => ({
      source: settings.on ? settings.model : "Sample answer",
      model: settings.model,
      sampleLines: SAMPLE_LINES,
      suggest: async (request, lines, signal) =>
        settings.on
          ? askLocalModel(settings, request, lines, signal)
          : (sampleAnswer(request, lines) ?? { ok: false, message: "This page only answers its own sample lines on SLQ. To use your lines, turn on Debrief in Settings." }),
      addNote: async () => ({ ok: true, message: "On this sample page, nothing is saved." }),
    }),
    [settings],
  );
  const value = useMemo(() => ({ ...grading, debrief }), [grading, debrief]);
  return <GradingProvider value={value}>{children}</GradingProvider>;
}
