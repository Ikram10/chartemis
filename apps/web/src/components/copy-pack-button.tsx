"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { PeriodPack } from "@/lib/review-pack/period";
import { cn } from "@/lib/utils";
import { useViewMode } from "@/lib/view-mode";

/** A week's or a recap's trades for its pack: ready (the lab), or read when you press Copy (the app). */
export type PackSource = PeriodPack | ((hide: boolean) => Promise<PeriodPack | null>);

/** Why nothing was copied, in the page's words. */
class CopyProblem extends Error {}

/** The period's trades; refused when they can't be read or no longer match the figures on the page. */
export async function periodTrades(source: PackSource, shown: number, hide: boolean): Promise<PeriodPack> {
  const period = typeof source === "function" ? await source(hide).catch(() => null) : source;
  if (!period) throw new CopyProblem("These trades couldn't be read, so nothing was copied. Try again.");
  if (period.trades.length !== shown) throw new CopyProblem("Your trades have changed since this page loaded. Reload it, then copy again.");
  return period;
}

const UNBUILT = "The text couldn't be put together, so nothing was copied. Try again.";
const LEFT_OUT = "Privacy mode leaves out money, size and what you typed.";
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
 * "Copy summary" (docs/phases/v2-ai.md, step 1): copies this screen's figures and your notes as text to
 * paste anywhere. The last tool in the page's toolbar on every screen that has it (Ikram, 26 Dec 2026).
 * The app sends nothing anywhere. `compact`: the icon alone where the toolbar's row is narrow, as Export PDF.
 */
export function CopyPackButton({ build, compact = false }: { build: () => string | Promise<string>; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "copied">("idle");
  const [hovered, setHovered] = useState(false);
  const privacy = useViewMode((s) => s.mode === "privacy");
  const [problem, setProblem] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    if (state === "busy") return;
    clearTimeout(timer.current);
    setState("busy");
    setProblem(null);
    const text = (async () => build())().catch((e) => {
      throw e instanceof CopyProblem ? e : new CopyProblem(UNBUILT);
    });
    text.catch(() => {});
    try {
      await toClipboard(text);
      setState("copied");
      timer.current = setTimeout(() => setState("idle"), 4000);
    } catch (e) {
      setState("idle");
      setProblem(e instanceof CopyProblem ? e.message : BLOCKED);
    }
  }

  const said = problem ?? (state === "copied" ? `Copied as text. Nothing was sent.${privacy ? ` ${LEFT_OUT}` : ""}` : "");
  // The message stays until it times out, or you press Esc, click elsewhere or move on.
  useEffect(() => {
    if (!said) return;
    const clear = () => {
      setProblem(null);
      setState((s) => (s === "copied" ? "idle" : s));
    };
    const outside = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && clear();
    const esc = (e: KeyboardEvent) => (e.key === "Escape" || e.key === "Tab") && clear();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [said]);

  const Icon = state === "copied" ? Check : Copy;
  return (
    <div ref={wrap} className="print:hidden">
      {/* The bubble floats beside the button and never takes focus, so nothing moves and Tab goes on from here. */}
      <Tooltip open={said !== "" || hovered} onOpenChange={setHovered}>
        <TooltipTrigger render={<Button variant="secondary" onClick={copy} aria-disabled={state === "busy" || undefined} />}>
          <Icon aria-hidden strokeWidth={1.5} />
          {/* The longest label keeps the button's width, so nothing beside it moves. */}
          <span className={cn("grid text-left", compact && "sm:max-xl:sr-only")}>
            <span aria-hidden className="invisible col-start-1 row-start-1">Copy summary</span>
            <span className="col-start-1 row-start-1">{state === "busy" ? "Copying…" : state === "copied" ? "Copied" : "Copy summary"}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" className={cn("print:hidden", said && "type-label")}>
          <span className={cn(problem && "text-warn")}>
            {said || `Copies this page's figures${privacy ? "" : " and notes"} as text, to paste anywhere. Nothing is sent.${privacy ? ` ${LEFT_OUT}` : ""}`}
          </span>
        </TooltipContent>
      </Tooltip>
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}
