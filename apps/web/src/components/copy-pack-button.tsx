"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { PeriodPack } from "@/lib/review-pack/period";
import { cn } from "@/lib/utils";

/** A week's or a recap's trades for its pack: ready (the lab), or read when you press Copy (the app). */
export type PackSource = PeriodPack | (() => Promise<PeriodPack | null>);

/** Why nothing was copied, in the page's words. */
class CopyProblem extends Error {}

/** The period's trades; refused when they can't be read or no longer match the figures on the page. */
export async function periodTrades(source: PackSource, shown: number): Promise<PeriodPack> {
  const period = typeof source === "function" ? await source().catch(() => null) : source;
  if (!period) throw new CopyProblem("These trades couldn't be read, so nothing was copied. Try again.");
  if (period.trades.length !== shown) throw new CopyProblem("Your trades have changed since this page loaded. Reload it, then copy again.");
  return period;
}

const BLOCKED = "Your browser blocked copying. Allow clipboard access for this site, then try again.";

/** Put text on the clipboard. The write starts inside the click even while the text loads: Safari and Firefox refuse it later. */
async function toClipboard(text: Promise<string>): Promise<void> {
  if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
    try {
      return await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })) })]);
    } catch {
      // A browser that doesn't take a promise here, or text that couldn't be built: decided below.
    }
  }
  const ready = await text;
  await navigator.clipboard.writeText(ready).catch(() => {
    throw new CopyProblem(BLOCKED);
  });
}

/**
 * "Copy for AI" (docs/phases/v2-ai.md, step 1): copies this screen's figures and your notes as text to
 * paste into an AI assistant. The app sends nothing anywhere.
 */
export function CopyPackButton({ build, variant = "outline", className }: { build: () => string | Promise<string>; variant?: "outline" | "ghost"; className?: string }) {
  const [state, setState] = useState<"idle" | "busy" | "copied">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    if (state === "busy") return;
    clearTimeout(timer.current);
    setState("busy");
    setProblem(null);
    const text = (async () => build())();
    text.catch(() => {});
    try {
      await toClipboard(text);
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), 2500);
    } catch (e) {
      setState("idle");
      setProblem(e instanceof CopyProblem ? e.message : BLOCKED);
    }
  }

  const Icon = state === "copied" ? Check : Copy;
  return (
    <div className={cn("flex flex-col items-start gap-1 print:hidden", className)}>
      <Tooltip>
        <TooltipTrigger render={<Button variant={variant} onClick={copy} aria-disabled={state === "busy" || undefined} />}>
          <Icon aria-hidden strokeWidth={1.5} />
          {/* The longest label keeps the button's width, so nothing beside it moves. */}
          <span className="grid text-left">
            <span aria-hidden className="invisible col-start-1 row-start-1">Copy for AI</span>
            <span className="col-start-1 row-start-1">{state === "busy" ? "Copying…" : state === "copied" ? "Copied" : "Copy for AI"}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>Copies this page&apos;s figures and your notes as text, to paste into an AI assistant. Nothing is sent.</TooltipContent>
      </Tooltip>
      <p role="status" className={cn("type-label", problem ? "max-w-72 text-warn" : "sr-only")}>
        {problem ?? (state === "copied" ? "Copied. Paste it into an AI assistant." : "")}
      </p>
    </div>
  );
}
