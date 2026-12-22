"use client";

import { ATTACHMENT_LIMITS, attachmentFileProblem, type AttachmentOwner } from "@chartemis/core";
import { ChevronLeft, ChevronRight, EyeOff, ImageUp, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState, type ClipboardEvent as ReactClipboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AttachmentBackend, AttachmentItem } from "@/lib/attachments/types";
import { cn } from "@/lib/utils";
import { useAttachmentBackend } from "./backend-context";

/**
 * Screenshots on a trade, a day or a note (4E-ii, design-direction §2.6): drop, paste or choose PNG
 * or JPG files up to 10 MB; each opens larger, with previous and next; Delete asks first (Q27). The
 * list loads in the browser, so it never holds up the page around it. The drop zone is the control
 * (click, Enter or Space to choose; with focus on it, Ctrl+V pastes); `paste` takes Ctrl+V anywhere on
 * the page (the grading panel). Once screenshots exist the zone shrinks to one line, so they lead.
 */
export function AttachmentGallery({
  owner,
  backend: given,
  label = "Screenshots",
  paste = false,
  columns = "auto",
  veiled = false,
  veiledCount = null,
  heading: Heading = "h3",
  className,
}: {
  owner: AttachmentOwner;
  /** Defaults to the provider's (the app's unless the lab sets its own). */
  backend?: AttachmentBackend;
  label?: string;
  paste?: boolean;
  /** `"auto"` fills available width; `3` keeps thumbnails compact in a 3-column grid (P1-10). */
  columns?: "auto" | 3;
  /** H3 = A: suppress previews and `backend.list` reads while keeping paste/drop upload active. */
  veiled?: boolean;
  /** Optional pre-supplied count while veiled, avoiding a signed-URL list call. */
  veiledCount?: number | null;
  /** Its heading level: "h2" where it follows the page title. */
  heading?: "h2" | "h3";
  className?: string;
}) {
  const fromContext = useAttachmentBackend();
  const backend = given ?? fromContext;
  const [items, setItems] = useState<readonly AttachmentItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [veiledNote, setVeiledNote] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [open, setOpen] = useState<AttachmentItem | null>(null);
  const [confirm, setConfirm] = useState<AttachmentItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [expandedOwner, setExpandedOwner] = useState<string | null>(null);
  const [addedWhileVeiled, setAddedWhileVeiled] = useState<Readonly<Record<string, number>>>({});
  const input = useRef<HTMLInputElement>(null);
  const thumbs = useRef(new Map<string, HTMLButtonElement>());
  const zone = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const ownerKey = `${owner.kind}:${owner.id}`;
  if (!veiled && expandedOwner !== null) setExpandedOwner(null);
  const isVeiled = veiled && expandedOwner !== ownerKey;
  const addedHere = addedWhileVeiled[ownerKey] ?? 0;

  // Signed links last an hour: the list is read on load, again when a picture fails (a link that ran
  // out), and on returning to a tab left open for most of the hour.
  const loadedAt = useRef(0);
  const apply = useCallback((res: Awaited<ReturnType<AttachmentBackend["list"]>>) => {
    loadedAt.current = Date.now();
    if (!res.ok) return setLoadError(res.message);
    setLoadError(null);
    // Merged by id, so an upload that finished before the first list arrived is kept.
    setItems((list) => {
      const fresh = new Map(res.items.map((x) => [x.id, x]));
      return [...res.items, ...(list ?? []).filter((x) => !fresh.has(x.id))];
    });
  }, []);
  const reload = useCallback(
    () => backend.list(owner).then(apply),
    // The owner is compared by value (kind and id), so a new object for the same owner doesn't reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ownerKey, backend, apply],
  );
  useEffect(() => {
    if (isVeiled) return;
    let live = true;
    void backend.list(owner).then((res) => live && apply(res));
    const onFocus = () => {
      if (Date.now() - loadedAt.current > 45 * 60_000) void reload();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      live = false;
      window.removeEventListener("focus", onFocus);
    };
    // If Show or Reveal won a race with a veiled upload, list again once registration finishes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, backend, apply, reload, isVeiled, addedHere]);
  const retried = useRef(0);
  const onImageError = () => {
    // At most once a minute, so a picture that is really gone doesn't loop.
    if (Date.now() - retried.current < 60_000) return;
    retried.current = Date.now();
    void reload();
  };

  const count = items?.length ?? (veiledCount ?? 0) + addedHere;
  const add = useCallback(
    async (files: readonly File[]) => {
      // Checked by the same rule as the server, so a GIF or an oversized file never uploads.
      const images = files.filter((f) => !attachmentFileProblem(f));
      if (!images.length) {
        if (files.length) setMessage(attachmentFileProblem(files[0]!));
        return;
      }
      const room = ATTACHMENT_LIMITS.perOwner - count;
      if (room <= 0) return setMessage(`This has ${ATTACHMENT_LIMITS.perOwner} screenshots, the most there can be.`);
      setMessage(null);
      setVeiledNote(null);
      const take = images.slice(0, room);
      let done = 0;
      for (const [i, file] of take.entries()) {
        setUploading(take.length > 1 ? `Uploading ${i + 1} of ${take.length}…` : "Uploading…");
        const res = await backend.upload(owner, file, { veiled: isVeiled });
        setUploading(null);
        if (!res.ok) {
          const left = take.length - done - 1;
          setMessage(left > 0 ? `${res.message} ${left} more ${left === 1 ? "wasn't" : "weren't"} added.` : res.message);
          return;
        }
        done += 1;
        // Once the gallery has been listed, keep its capacity accurate even after Hide.
        setItems((list) => {
          if (isVeiled && list === null) return null;
          if (list?.some((x) => x.id === res.item.id)) return list;
          return [...(list ?? []), res.item];
        });
        if (isVeiled) {
          setAddedWhileVeiled((prev) => ({ ...prev, [ownerKey]: (prev[ownerKey] ?? 0) + 1 }));
        }
      }
      if (isVeiled && done > 0) {
        setVeiledNote(done === 1 ? "Screenshot saved. Preview stays hidden until you show or reveal." : `${done} screenshots saved. Previews stay hidden until you show or reveal.`);
      }
      const skipped = files.length - images.length;
      if (images.length > take.length) setMessage(`Only ${take.length} added: this can hold ${ATTACHMENT_LIMITS.perOwner} screenshots.`);
      else if (skipped) setMessage(`${skipped} ${skipped === 1 ? "file wasn't" : "files weren't"} added: a screenshot is a PNG or JPG up to 10 MB.`);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ownerKey, backend, count, isVeiled],
  );

  // On the grading panel a pasted screenshot is taken from anywhere on the page (not while typing).
  useEffect(() => {
    if (!paste) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target;
      if (target instanceof Element && target.closest('[contenteditable]:not([contenteditable="false"])')) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        void add(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [paste, add]);

  const full = count >= ATTACHMENT_LIMITS.perOwner;
  const remove = async (item: AttachmentItem) => {
    setBusy(true);
    const res = await backend.remove(owner, item.id);
    setBusy(false);
    if (!res.ok) return setMessage(res.message);
    // Focus moves to the next screenshot, else the previous one, else the drop zone (never the page top).
    const list = items ?? [];
    const at = list.findIndex((x) => x.id === item.id);
    const next = list[at + 1] ?? list[at - 1];
    setConfirm(null);
    setOpen(null);
    setItems(list.filter((x) => x.id !== item.id));
    setMessage(null);
    const focus = () => (next ? thumbs.current.get(next.id) : zone.current)?.focus();
    requestAnimationFrame(() => requestAnimationFrame(focus));
  };
  const choose = () => input.current?.click();
  const openAt = open ? (items ?? []).findIndex((x) => x.id === open.id) : -1;
  const step = (d: number) => {
    const next = (items ?? [])[openAt + d];
    if (next?.url) setOpen(next);
  };
  const dateOf = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

  const knownVeiledCount = veiledCount !== null ? veiledCount + addedHere : null;
  const veiledTitle = knownVeiledCount !== null ? `${label} hidden (${knownVeiledCount})` : `${label} hidden`;

  if (isVeiled) {
    return (
      <section
        aria-labelledby={titleId}
        className={cn("flex flex-col gap-2", className)}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void add([...e.dataTransfer.files]);
        }}
        onPaste={(e: ReactClipboardEvent) => {
          if (paste) return;
          const files = [...e.clipboardData.files];
          if (files.length) {
            e.preventDefault();
            void add(files);
          }
        }}
      >
        <div className={cn("flex min-h-10 flex-wrap items-center justify-between gap-2 rounded-md", dragging && "bg-raised px-2 py-1")}>
          <div className="flex min-w-0 items-center gap-2">
            <EyeOff aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
            <h3 id={titleId} className="type-label font-medium text-foreground tabular-nums">
              {veiledTitle}
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            {!full ? (
              <Button type="button" variant="ghost" size="sm" className="max-sm:min-h-11" onClick={choose}>
                <ImageUp aria-hidden strokeWidth={1.5} className="size-3.5" />
                Add
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-sm:min-h-11"
              onClick={() => {
                setVeiledNote(null);
                setExpandedOwner(ownerKey);
              }}
            >
              Show
            </Button>
          </div>
        </div>
        <p className="type-micro text-muted-foreground">
          {paste ? "Paste, drop or add screenshots. Previews stay hidden until you show or reveal." : "Drop or add screenshots. Previews stay hidden until you show or reveal."}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          multiple
          hidden
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            void add([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <p role="status" aria-live="polite" className={cn("type-label", message ? "text-warn" : uploading || veiledNote ? "text-muted-foreground" : "sr-only")}>
          {message ?? uploading ?? veiledNote ?? ""}
        </p>
      </section>
    );
  }

  return (
    <section
      aria-labelledby={titleId}
      className={cn("flex flex-col gap-3", className)}
      onPaste={(e: ReactClipboardEvent) => {
        if (paste) return;
        const files = [...e.clipboardData.files];
        if (files.length) {
          e.preventDefault();
          void add(files);
        }
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <Heading id={titleId} className="type-card-title">
            {label}
          </Heading>
          {items?.length ? (
            <span className="type-label tabular-nums text-muted-foreground">
              {items.length} of {ATTACHMENT_LIMITS.perOwner}
            </span>
          ) : null}
        </div>
        {veiled ? (
          <Button type="button" variant="ghost" size="sm" className="max-sm:min-h-11" onClick={() => setExpandedOwner(null)}>
            Hide
          </Button>
        ) : null}
      </div>
      {loadError ? (
        <p role="alert" className="type-label text-warn">
          {loadError}
        </p>
      ) : null}
      {items === null && !loadError ? (
        // Shaped like the content while the list loads (§5.5).
        <div aria-hidden className={cn("grid gap-3", columns === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]")}>
          <div className="aspect-video rounded-md bg-raised" />
          <div className="aspect-video rounded-md bg-raised" />
        </div>
      ) : null}
      {items?.length ? (
        <ul className={cn("grid gap-3", columns === 3 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]")} aria-label={label}>
          {items.map((item, i) => (
            <li key={item.id} className="group relative">
              <button
                ref={(el) => {
                  if (el) thumbs.current.set(item.id, el);
                  else thumbs.current.delete(item.id);
                }}
                type="button"
                disabled={!item.url}
                onClick={() => setOpen(item)}
                className="flex aspect-video w-full items-center justify-center overflow-hidden rounded-md bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label={`Open screenshot ${i + 1} of ${items.length}, added ${dateOf(item.createdAt)}`}
              >
                {item.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, never optimised
                  <img src={item.url} alt="" onError={onImageError} className="h-full w-full object-cover" />
                ) : (
                  <span className="type-label text-muted-foreground">Couldn&apos;t load this screenshot</span>
                )}
              </button>
              <Button
                size="icon"
                variant="outline"
                aria-label={`Delete screenshot ${i + 1}`}
                onClick={() => setConfirm(item)}
                className="absolute top-1.5 right-1.5 size-7 bg-surface opacity-70 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 max-sm:after:-inset-[9px] sm:pointer-coarse:after:-inset-[9px]"
              >
                <Trash2 aria-hidden strokeWidth={1.5} className="size-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {full ? (
        <p className="type-label text-muted-foreground">This has {ATTACHMENT_LIMITS.perOwner} screenshots, the most there can be.</p>
      ) : (
        // The whole zone is the control: click, Enter or Space chooses files; with focus here, Ctrl+V pastes.
        <div
          ref={zone}
          role="button"
          tabIndex={0}
          // Its name is its visible text ("Drop or paste screenshots here, or click to choose"), as WCAG 2.5.3 asks.
          onClick={choose}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              choose();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void add([...e.dataTransfer.files]);
          }}
          className={cn(
            "flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            // Once screenshots exist the zone is one quiet line, so the pictures lead.
            items?.length ? "px-4 py-3 text-left" : "flex-col px-6 py-6 text-center",
            dragging && "border-solid border-foreground/40 bg-raised",
          )}
        >
          <ImageUp aria-hidden strokeWidth={1.5} className="size-5 shrink-0 text-muted-foreground" />
          <span className={cn("flex flex-col gap-0.5", items?.length ? "" : "items-center")}>
            <span className="type-body">{paste ? "Paste a screenshot, drop one here, or click to choose" : "Drop or paste screenshots here, or click to choose"}</span>
            <span className="type-label text-muted-foreground">PNG or JPG, up to 10 MB</span>
          </span>
        </div>
      )}
      {/* Outside the drop zone, so the zone has no control inside it; the zone opens it. */}
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg"
        multiple
        hidden
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          void add([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <p role="status" aria-live="polite" className={cn("type-label", message ? "text-warn" : uploading ? "text-muted-foreground" : "sr-only")}>
        {message ?? uploading ?? (items === null && !loadError ? "Loading screenshots" : "")}
      </p>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[92dvh] flex-col gap-3 sm:max-w-[min(92vw,1400px)]"
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") step(-1);
            if (e.key === "ArrowRight") step(1);
          }}
        >
          <DialogHeader>
            <DialogTitle>
              Screenshot {openAt + 1} of {count}
            </DialogTitle>
            <DialogDescription>{open ? `Added ${dateOf(open.createdAt)}. The arrow keys move between screenshots.` : ""}</DialogDescription>
          </DialogHeader>
          {open?.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link, never optimised
            <img src={open.url} alt={`Screenshot ${openAt + 1}, added ${dateOf(open.createdAt)}`} onError={onImageError} className="min-h-0 w-full flex-1 object-contain" />
          ) : null}
          <DialogFooter className="max-sm:gap-3 sm:pointer-coarse:gap-4">
            <Button variant="secondary" size="icon" disabled={openAt <= 0} onClick={() => step(-1)} aria-label="Previous screenshot">
              <ChevronLeft aria-hidden strokeWidth={1.5} />
            </Button>
            <Button variant="secondary" size="icon" disabled={openAt < 0 || openAt >= count - 1} onClick={() => step(1)} aria-label="Next screenshot">
              <ChevronRight aria-hidden strokeWidth={1.5} />
            </Button>
            <Button variant="outline" onClick={() => open && setConfirm(open)}>
              <Trash2 aria-hidden strokeWidth={1.5} /> Delete
            </Button>
            <Button variant="secondary" onClick={() => setOpen(null)}>
              <X aria-hidden strokeWidth={1.5} /> Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this screenshot?</DialogTitle>
            <DialogDescription>It is deleted for good and can&apos;t be brought back.</DialogDescription>
          </DialogHeader>
          <DialogFooter className="max-sm:gap-3 sm:pointer-coarse:gap-4">
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => confirm && void remove(confirm)}>
              <Trash2 aria-hidden strokeWidth={1.5} /> Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
