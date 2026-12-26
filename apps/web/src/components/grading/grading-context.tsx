"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SessionNow } from "@/components/shell/session-indicator";
import type { DebriefSetup } from "./debrief-card";
import type { GradingSource, GradingStore } from "@/lib/grading/engine";

/** What the grading queue and panel run on: the lab's fixtures, or your own trades (/grade). */
export interface GradingContextValue {
  readonly src: GradingSource;
  readonly useGrading: GradingStore;
  readonly shell: { readonly variant: "lab" | "app"; readonly now?: SessionNow };
  /** Where "All graded" leads back to, and its words. */
  readonly homeHref: string;
  /** A live trade opened outside the queue (`returnPath`): the frame stays under Grade, not Backtesting. */
  readonly live?: boolean;
  readonly homeLabel: string;
  /** Today → Close, offered as the next step once the queue is clear (audit P2-2); absent where it doesn't apply (a backtest session). */
  readonly closeHref?: string;
  /** A line under "All graded", such as the lab's "kept in this tab only". */
  readonly note?: string;
  /** Gates results-hidden mode to providers wired with the SSR cookie and veiled attachments. */
  readonly allowHideResults?: boolean;
  /** Resumable mobile review (#179) in the lab and live queue, outside backtest sessions. */
  readonly allowResumableDrafts?: boolean;
  /** The Debrief card (docs/phases/v2-ai.md, step 2b). Only its lab preview sets it. */
  readonly debrief?: DebriefSetup;
}

const GradingContext = createContext<GradingContextValue | null>(null);

export function GradingProvider({ value, children }: { value: GradingContextValue; children: ReactNode }) {
  return <GradingContext.Provider value={value}>{children}</GradingContext.Provider>;
}

export function useGradingContext(): GradingContextValue {
  const v = useContext(GradingContext);
  if (!v) throw new Error("The grading panel needs a GradingProvider");
  return v;
}
