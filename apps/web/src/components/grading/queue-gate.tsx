"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

/** With nothing queued, /grade shows what to do next; a trade opened by its own link still opens. */
export function QueueGate({ gate, children }: { gate: ReactNode; children: ReactNode }) {
  return useSelectedLayoutSegment() === null ? gate : children;
}
