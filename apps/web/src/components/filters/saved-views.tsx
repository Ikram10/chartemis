"use client";

import { Bookmark, ChevronDown, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { deleteView, saveView } from "@/lib/views/actions";
import type { SavedView, SavedViewsBackend, ViewScreen } from "@/lib/views/types";

const APP_BACKEND: SavedViewsBackend = { save: saveView, remove: deleteView };

/**
 * Saved views (V1.1 P1-11, 0029): a name for the filters and date range in the URL, per screen. A
 * view is a link, so opening one is the same as following a shared URL.
 */
/** The lab's views live in memory; nothing is sent anywhere. */
const LAB_BACKEND: SavedViewsBackend = {
  save: async (_screen, name, query) => ({ ok: true, view: { id: `lab-${name.toLowerCase()}`, name, query } }),
  remove: async () => ({ ok: true }),
};

export function SavedViews({ screen, initial, local = false }: { screen: ViewScreen; initial: readonly SavedView[]; local?: boolean }) {
  const backend = local ? LAB_BACKEND : APP_BACKEND;
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  const [views, setViews] = useState<readonly SavedView[]>(initial);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const id = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const deleteButtons = useRef(new Map<string, HTMLButtonElement>());

  const save = async () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    const res = await backend.save(screen, name.trim(), query);
    setBusy(false);
    if (!res.ok) return setMessage(res.message);
    setViews((v) => [...v.filter((x) => x.id !== res.view.id), res.view].sort((a, b) => a.name.localeCompare(b.name)));
    setName("");
    setMessage(`Saved "${res.view.name}".`);
    // Save disables once the name clears: keep focus in the popover, on the name (ux-reviewer).
    nameRef.current?.focus();
  };
  const remove = async (view: SavedView) => {
    setBusy(true);
    const res = await backend.remove(view.id);
    setBusy(false);
    setConfirming(null);
    if (!res.ok) return setMessage(res.message);
    setViews((v) => v.filter((x) => x.id !== view.id));
    setMessage(`Deleted "${view.name}".`);
    requestAnimationFrame(() => nameRef.current?.focus());
  };

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setMessage(null);
          setConfirming(null);
        }
      }}
    >
      <PopoverTrigger render={<Button variant="secondary" />}>
        <Bookmark aria-hidden strokeWidth={1.5} />
        Views
        <ChevronDown aria-hidden strokeWidth={1.5} />
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={16} className="flex w-80 flex-col gap-3 p-3">
        {views.length ? (
          <ul aria-label="Saved views" className="flex max-h-72 flex-col overflow-y-auto">
            {views.map((v) => (
              <li key={v.id} className="flex items-center gap-1">
                <Link
                  href={`${pathname}${v.query ? `?${v.query}` : ""}` as Route}
                  onClick={() => setOpen(false)}
                  aria-current={v.query === query ? "page" : undefined}
                  className="type-body flex h-8 min-w-0 flex-1 items-center truncate rounded-md px-2 outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:font-medium"
                >
                  {v.name}
                </Link>
                {confirming === v.id ? (
                  <span className="flex shrink-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        setConfirming(null);
                        requestAnimationFrame(() => deleteButtons.current.get(v.id)?.focus());
                      }}
                    >
                      Cancel
                    </Button>
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => remove(v)}>
                      Delete
                    </Button>
                  </span>
                ) : (
                  <Button
                    ref={(el) => {
                      if (el) deleteButtons.current.set(v.id, el);
                      else deleteButtons.current.delete(v.id);
                    }}
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete the view "${v.name}"`}
                    onClick={() => setConfirming(v.id)}
                  >
                    <Trash2 aria-hidden strokeWidth={1.5} />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-label text-muted-foreground">No saved views here yet. Set filters and a date range, then name them.</p>
        )}
        <form
          className="flex flex-col gap-1.5 border-t border-border pt-3"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label htmlFor={`${id}-name`} className="type-label text-muted-foreground">
            {query ? "Save what's shown now as" : "Save this view (no filters) as"}
          </label>
          <div className="flex gap-2">
            <Input ref={nameRef} id={`${id}-name`} value={name} onChange={(e) => setName(e.currentTarget.value)} maxLength={60} placeholder="London losers" className="h-8" />
            <Button type="submit" variant="outline" disabled={busy || !name.trim()}>
              Save
            </Button>
          </div>
          <p className="type-micro text-muted-foreground normal-case">The same name replaces that view.</p>
        </form>
        <p role="status" aria-live="polite" className="type-label text-muted-foreground empty:hidden">
          {message}
        </p>
      </PopoverContent>
    </Popover>
  );
}
