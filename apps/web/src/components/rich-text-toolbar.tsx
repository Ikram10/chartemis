"use client";

import {
  AlignLeft,
  Bold,
  Italic,
  Link as LinkIcon,
  List,
  Maximize2,
  Mic,
  Palette,
  Redo2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

const GROUPS: readonly (readonly { id: string; label: string; Icon: LucideIcon; toggle?: boolean }[])[] = [
  [
    { id: "bold", label: "Bold", Icon: Bold, toggle: true },
    { id: "italic", label: "Italic", Icon: Italic, toggle: true },
    { id: "link", label: "Link", Icon: LinkIcon },
    { id: "colour", label: "Text colour", Icon: Palette },
  ],
  [
    { id: "align", label: "Align", Icon: AlignLeft },
    { id: "list", label: "List", Icon: List, toggle: true },
  ],
  [
    { id: "undo", label: "Undo", Icon: Undo2 },
    { id: "redo", label: "Redo", Icon: Redo2 },
  ],
  [
    { id: "dictate", label: "Dictate", Icon: Mic },
    { id: "fullscreen", label: "Full screen", Icon: Maximize2 },
  ],
];

/**
 * Look of the notes toolbar only (design-direction §2.4). It edits nothing yet: the editor
 * library is a Phase 4 decision.
 */
export function RichTextToolbar({ className, disabled = false }: { className?: string; disabled?: boolean }) {
  const [active, setActive] = useState<ReadonlySet<string>>(new Set());

  return (
    <div
      role="toolbar"
      aria-label="Text formatting"
      className={cn("flex min-h-10 flex-wrap items-center gap-1 rounded-md bg-raised px-1.5 py-1.5", className)}
    >
      {GROUPS.map((group, index) => (
        <div key={index} className="flex items-center gap-1">
          {index > 0 ? <Separator orientation="vertical" className="mx-1 h-5" /> : null}
          {group.map(({ id, label, Icon, toggle }) => {
            const pressed = active.has(id);
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                aria-label={label}
                aria-pressed={toggle ? pressed : undefined}
                onClick={() => {
                  if (!toggle) return;
                  setActive((previous) => {
                    const next = new Set(previous);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  });
                }}
                className={cn(
                  "inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
                  pressed && "segment-active",
                )}
              >
                <Icon aria-hidden strokeWidth={1.5} className="size-4" />
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
