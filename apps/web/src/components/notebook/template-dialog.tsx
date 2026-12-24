"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRef, useState } from "react";
import { TemplateText } from "@/components/start-my-day/plan-tab";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface TemplateChoice {
  readonly id: string;
  readonly name: string;
  readonly body: string;
}

/**
 * Choose one of your templates (4E-i; the lab's picker, §2.6 fallback: a list with a preview). Using
 * it on a note that already has text replaces that text, so the dialog says so. With none of your
 * own yet, it points to the Templates page, where the London/NY FX ones can be added.
 */
export function TemplateDialog({
  open,
  onOpenChange,
  templates,
  defaultId,
  replaces,
  onUse,
  manageHref = "/notebook/templates",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templates: readonly TemplateChoice[];
  defaultId: string | null;
  /** The note has text, which the template would replace. */
  replaces: boolean;
  onUse: (t: TemplateChoice) => void;
  manageHref?: string;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Blank is always a choice (4E plan decision 4); your templates follow.
  const choices: readonly TemplateChoice[] = templates.length ? [{ id: "blank", name: "Blank", body: "" }, ...templates] : templates;
  const selected = choices.find((t) => t.id === selectedId) ?? choices.find((t) => t.id === defaultId) ?? choices[0] ?? null;
  const preview = useRef<HTMLElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent initialFocus={selected ? preview : undefined} className="flex max-h-[85dvh] flex-col gap-4 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Choose template</DialogTitle>
          <DialogDescription>{replaces ? "Using a template replaces what this note says now." : "A template fills the note; you then write over it."}</DialogDescription>
        </DialogHeader>
        {selected ? (
          <div className="grid grid-cols-1 min-h-0 flex-1 gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
            <ul className="flex flex-col gap-1" aria-label="Templates">
              {choices.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={t.id === selected.id}
                    onClick={() => setSelectedId(t.id)}
                    className={cn(
                      "flex w-full flex-col items-start gap-0.5 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      t.id === selected.id ? "segment-active" : "hover:bg-raised",
                    )}
                  >
                    <span className="text-sm font-medium">{t.name}</span>
                    {t.id === defaultId ? <span className="type-label text-muted-foreground">Default</span> : null}
                  </button>
                </li>
              ))}
            </ul>
            <section
              ref={preview}
              aria-label={`Preview: ${selected.name}`}
              tabIndex={0}
              className="min-h-0 overflow-y-auto rounded-md bg-raised p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {selected.body.trim() ? <TemplateText body={selected.body} /> : <p className="type-body text-muted-foreground">This template is blank.</p>}
            </section>
          </div>
        ) : (
          <p className="type-body text-muted-foreground">You have no templates for this yet. Add your own, or the London/NY FX ones, on the Templates page.</p>
        )}
        <DialogFooter>
          <Link href={manageHref as Route} className={buttonVariants({ variant: "secondary" })}>
            Manage templates
          </Link>
          {selected ? (
            <Button
              onClick={() => {
                onUse(selected);
                onOpenChange(false);
              }}
            >
              {replaces ? "Replace with template" : "Use template"}
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
