"use client";

import {
  ChevronDown,
  ChevronRight,
  Ellipsis,
  FilePlus,
  FileText,
  FolderPlus,
  PanelLeftClose,
  Search,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type MutableRefObject,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { RatingCell } from "@/components/trades/rating-cell";
import { Unread } from "@/components/unread";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useForgetDeletedNotes } from "./use-saved-doc";
import { Input } from "@/components/ui/input";
import type { CreatedResult, NotebookResult } from "@/lib/notebook/actions";
import type { NotebookData } from "@/lib/notebook/data";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import {
  computeRestoredWindow,
  computeVisibleWindow,
  filterFolderEntries,
  INITIAL_VISIBLE_ROWS,
  INITIAL_WINDOW,
  LOAD_MORE_STEP,
  type FolderBrowseAnchor,
  type WindowRange,
} from "./notebook-nav-helpers";

export interface NotebookNavEntry {
  readonly key: string;
  readonly href: Route;
  readonly title: string;
  readonly preview: string;
  readonly sortKey: string;
  readonly figure?: { readonly text: string; readonly tone: string } | null;
  readonly trade?: TradeListRow;
  readonly sub?: string;
}

export interface NotebookNavFolderItem {
  readonly key: string;
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly count: number;
  /** Its contents couldn't be read: said in the folder, with no count. */
  readonly unread?: boolean;
}

export interface NotebookNavFolderActions {
  readonly createFolder: (name: string) => Promise<CreatedResult>;
  readonly createNote: (folderId: string) => Promise<CreatedResult>;
  readonly saveFolder: (
    id: string,
    rev: number,
    input: { name: string; defaultTemplateId: string | null },
  ) => Promise<NotebookResult>;
  readonly deleteFolder: (id: string, rev: number) => Promise<NotebookResult>;
  readonly emptyTrash: () => Promise<NotebookResult>;
}

const PREMIUM_NARROW = "(max-width: 959.98px)";
const WEEKLY_FOLDER_KEY = "weekly";

function subscribeNarrow(listener: () => void) {
  const mq = window.matchMedia(PREMIUM_NARROW);
  mq.addEventListener("change", listener);
  return () => mq.removeEventListener("change", listener);
}

function getIsNarrow() {
  return window.matchMedia(PREMIUM_NARROW).matches;
}

function focusNoteTitleHeading() {
  requestAnimationFrame(() => {
    const heading = document.getElementById("note-title");
    if (!heading) return;
    if (heading.tabIndex < 0 && heading.tagName !== "INPUT" && heading.tagName !== "TEXTAREA") {
      heading.tabIndex = -1;
    }
    heading.focus({ preventScroll: true });
  });
}

function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  action,
  onConfirm,
  busy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="outline" disabled={busy} onClick={onConfirm}>
            <Trash2 aria-hidden strokeWidth={1.5} /> {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NoteRowLink({
  entry,
  linkHref,
  isCurrent,
  pinnedLabel,
  onSelectNote,
}: {
  entry: NotebookNavEntry;
  linkHref: Route;
  isCurrent: boolean;
  pinnedLabel?: string;
  onSelectNote?: (targetLiveHref: string) => void;
}) {
  return (
    <Link
      href={linkHref}
      prefetch={false}
      aria-current={isCurrent ? "page" : undefined}
      onClick={onSelectNote ? () => onSelectNote(entry.href) : undefined}
      className={cn(
        "relative flex flex-col gap-1 rounded-md px-2.5 py-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
        "max-sm:min-h-11 pointer-coarse:min-h-11",
        isCurrent
          ? "bg-nav-active pl-3 text-foreground"
          : "text-foreground hover:bg-state-hover",
      )}
    >
      {isCurrent ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-1 left-0 w-[3px] rounded-r-full bg-brass"
        />
      ) : null}
      {pinnedLabel ? (
        <span className="type-label text-muted-foreground">{pinnedLabel}</span>
      ) : null}
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span
          title={entry.title}
          className={cn("min-w-0 flex-1 truncate text-sm leading-5", isCurrent ? "font-medium" : "font-normal")}
        >
          {entry.title}
        </span>
        {/* R stays visible in privacy (Q49): the list shows R only, never money. */}
        {entry.figure ? (
          <span className={cn("type-label shrink-0 tabular-nums", entry.figure.tone)}>
            {entry.figure.text}
          </span>
        ) : null}
      </span>
      {entry.trade ? (
        <span className="flex min-w-0 flex-wrap items-center gap-2">
          {entry.sub ? (
            <span className="type-label text-muted-foreground">{entry.sub}</span>
          ) : (
            <RatingCell t={entry.trade} linkUngraded={false} />
          )}
        </span>
      ) : entry.sub ? (
        <span className="type-label text-muted-foreground">{entry.sub}</span>
      ) : null}
      {entry.preview.trim() ? (
        <span className="type-label line-clamp-1 break-words text-muted-foreground">
          {entry.preview}
        </span>
      ) : null}
    </Link>
  );
}

interface NavSurfaceProps {
  readonly items: readonly NotebookNavFolderItem[];
  readonly entriesByFolder: Readonly<Record<string, readonly NotebookNavEntry[]>>;
  readonly activeFolderKey: string;
  readonly expandedFolderKey: string | null;
  readonly onToggleFolder: (key: string) => void;
  readonly query: string;
  readonly onQueryChange: (next: string) => void;
  readonly visibleRange: WindowRange;
  readonly searchLimit: number;
  readonly onShowEarlier: () => void;
  readonly onShowMore: () => void;
  readonly getBrowseAnchor: (folderKey: string) => FolderBrowseAnchor | undefined;
  readonly saveBrowseAnchor: (folderKey: string, anchor: FolderBrowseAnchor) => void;
  readonly currentHref: string | null;
  readonly data: NotebookData;
  readonly actions: NotebookNavFolderActions;
  readonly templatesHref: string;
  readonly resolveHref?: (liveHref: string) => string;
  readonly mode: "desktop" | "sheet" | "inline";
  readonly addingFolder: boolean;
  readonly onAddingFolderChange: (adding: boolean) => void;
  readonly renamingFolderId: string | null;
  readonly onRenamingFolderIdChange: (id: string | null) => void;
  readonly addFolderButtonRef?: RefObject<HTMLButtonElement | null>;
  readonly onCollapseDesktop?: () => void;
  readonly hideDesktopButtonRef?: RefObject<HTMLButtonElement | null>;
  readonly onCloseSheet?: () => void;
  readonly onSelectNote?: (targetLiveHref: string) => void;
  readonly searchInputRef?: RefObject<HTMLInputElement | null>;
}

function NotebookNavSurface({
  items,
  entriesByFolder,
  activeFolderKey,
  expandedFolderKey,
  onToggleFolder,
  query,
  onQueryChange,
  visibleRange,
  searchLimit,
  onShowEarlier,
  onShowMore,
  getBrowseAnchor,
  saveBrowseAnchor,
  currentHref,
  data,
  actions,
  templatesHref,
  resolveHref,
  mode,
  addingFolder,
  onAddingFolderChange,
  renamingFolderId,
  onRenamingFolderIdChange,
  addFolderButtonRef,
  onCollapseDesktop,
  hideDesktopButtonRef,
  onCloseSheet,
  onSelectNote,
  searchInputRef,
}: NavSurfaceProps) {
  const forgetDeletedNotes = useForgetDeletedNotes();
  const router = useRouter();
  const baseId = useId();
  const [busy, startBusy] = useTransition();
  const [confirmState, setConfirmState] = useState<
    | { kind: "delete-folder"; folderId: string; folderName: string; folderRev: number }
    | { kind: "empty-trash"; count: number }
    | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const listScrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const restoringScrollRef = useRef(false);

  const deferredQuery = useDeferredValue(query);
  const mapHref = useCallback(
    (h: string) => (resolveHref ? resolveHref(h) : h) as Route,
    [resolveHref],
  );

  const freeFolder = useMemo(() => data.folders.find((f) => f.kind === "free")!, [data.folders]);
  const tradeFolderId = useMemo(() => data.folders.find((f) => f.kind === "trade")?.id, [data.folders]);

  const expandedMeta = useMemo(
    () => (expandedFolderKey ? data.folders.find((f) => f.id === expandedFolderKey) ?? null : null),
    [data.folders, expandedFolderKey],
  );

  // New note goes in the expanded folder when it holds user notes; from All notes or Favorites, in My notes.
  const newNoteTarget =
    expandedMeta && (expandedMeta.kind === "free" || expandedMeta.kind === "custom")
      ? expandedMeta
      : expandedFolderKey === "all" || expandedFolderKey === "favorites"
        ? freeFolder
        : null;

  const expandedEntries = useMemo(
    () => (expandedFolderKey ? entriesByFolder[expandedFolderKey] ?? [] : []),
    [entriesByFolder, expandedFolderKey],
  );

  const matched = useMemo(
    () => filterFolderEntries(expandedEntries, deferredQuery),
    [expandedEntries, deferredQuery],
  );

  const { visible, pinnedActive, activeIndex, remainingBefore, remainingAfter, start, end } = useMemo(
    () =>
      computeVisibleWindow(
        matched,
        deferredQuery.trim() ? { start: 0, end: searchLimit } : visibleRange,
        currentHref,
      ),
    [matched, deferredQuery, searchLimit, visibleRange, currentHref],
  );

  // Keep the first existing link in place when prepending rows. The browser may
  // anchor the focused button instead, or already have compensated for the shift.
  const prependAnchor = useRef<{ link: HTMLAnchorElement; offset: number; moveFocus: boolean } | null>(null);
  useLayoutEffect(() => {
    const anchor = prependAnchor.current;
    prependAnchor.current = null;
    const scroller = listScrollRef.current;
    if (!anchor || !scroller || !scroller.contains(anchor.link)) return;
    const offset = anchor.link.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    scroller.scrollTop += offset - anchor.offset;
    if (anchor.moveFocus) anchor.link.focus({ preventScroll: true });
  }, [start]);

  function handlePrepend(event: React.MouseEvent<HTMLButtonElement>) {
    const scroller = listScrollRef.current;
    const link = scroller?.querySelector<HTMLAnchorElement>("li[data-entry-key] a");
    if (scroller && link) {
      prependAnchor.current = {
        link,
        offset: link.getBoundingClientRect().top - scroller.getBoundingClientRect().top,
        moveFocus: document.activeElement === event.currentTarget,
      };
    }
    onShowEarlier();
  }

  // F3: Restore entry-based scroll anchor after the folder's restored rows have mounted.
  // Guards against transient clamped scroll events overwriting the saved anchor.
  const trimmedDeferred = deferredQuery.trim();
  useLayoutEffect(() => {
    if (!expandedFolderKey) return;
    const el = listScrollRef.current;
    if (!el) return;
    restoringScrollRef.current = true;
    if (trimmedDeferred) {
      el.scrollTop = 0;
    } else {
      const anchor = getBrowseAnchor(expandedFolderKey);
      if (anchor) {
        const anchorEl = el.querySelector<HTMLElement>(`li[data-entry-key="${CSS.escape(anchor.entryKey)}"]`);
        if (anchorEl) {
          const containerTop = el.getBoundingClientRect().top;
          const itemTop = anchorEl.getBoundingClientRect().top;
          el.scrollTop = Math.max(0, el.scrollTop + (itemTop - containerTop) - anchor.offsetTop);
        } else {
          el.scrollTop = Math.min(anchor.scrollTop, Math.max(0, el.scrollHeight - el.clientHeight));
        }
      } else {
        el.scrollTop = 0;
      }
    }
    const raf = requestAnimationFrame(() => {
      restoringScrollRef.current = false;
    });
    return () => cancelAnimationFrame(raf);
  }, [expandedFolderKey, trimmedDeferred, mode, getBrowseAnchor]);

  // Progressive reveal via IntersectionObserver sentinel inside the expanded list scroll container.
  useEffect(() => {
    if (remainingAfter <= 0) return;
    const sentinel = sentinelRef.current;
    const root = listScrollRef.current;
    if (!sentinel || !root || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          onShowMore();
        }
      },
      { root, rootMargin: "120px 0px" },
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [remainingAfter, onShowMore, expandedFolderKey, trimmedDeferred]);

  const handleCreateNote = () => {
    if (!newNoteTarget) return;
    startBusy(async () => {
      const res = await actions.createNote(newNoteTarget.id);
      if (!res.ok) return setError(res.message);
      setError(null);
      const liveHref = `/notebook/note/${res.id}`;
      onSelectNote?.(liveHref);
      router.push(mapHref(liveHref));
    });
  };

  const handleRunMutation = (
    work: () => Promise<{ ok: boolean; message?: string }>,
    after?: () => void,
  ) => {
    startBusy(async () => {
      const res = await work();
      if (!res.ok) return setError(res.message ?? null);
      setError(null);
      setConfirmState(null);
      onRenamingFolderIdChange(null);
      after?.();
      router.refresh();
    });
  };

  const lastIndex = items.length - 1;
  const trashCount = entriesByFolder.trash?.length ?? 0;

  const renderFolderRow = (f: NotebookNavFolderItem) => {
    const isExpanded = expandedFolderKey === f.key;
    const isActiveFolder = activeFolderKey === f.key;
    const folderRecord = data.folders.find((x) => x.id === f.key);
    const isCustom = folderRecord?.kind === "custom";
    const isRenaming = isCustom && renamingFolderId === f.key;
    const panelId = `${baseId}-panel-${f.key}`;
    const renameId = `${baseId}-rename-${f.key}`;
    const searchId = `${baseId}-search-${f.key}`;

    return (
      <div key={f.key} className="flex flex-col">
        <div className="flex min-w-0 items-center gap-1">
          {isRenaming && folderRecord ? (
            <form
              className="flex min-w-0 flex-1 items-center gap-1.5 px-1 py-0.5"
              onSubmit={(e) => {
                e.preventDefault();
                const nm = new FormData(e.currentTarget).get("name")?.toString() ?? "";
                handleRunMutation(() =>
                  actions.saveFolder(folderRecord.id, folderRecord.rev, {
                    name: nm,
                    defaultTemplateId: folderRecord.defaultTemplateId,
                  }),
                );
              }}
            >
              <label htmlFor={renameId} className="sr-only">
                Rename folder {folderRecord.name}
              </label>
              <Input
                id={renameId}
                name="name"
                defaultValue={folderRecord.name}
                autoFocus
                maxLength={60}
                className="h-8 min-w-0 flex-1 text-sm max-sm:min-h-11 max-sm:text-base pointer-coarse:min-h-11"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onRenamingFolderIdChange(null);
                  }
                }}
              />
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                Save
              </Button>
            </form>
          ) : (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-controls={panelId}
              data-folder-key={f.key}
              data-active-folder={isActiveFolder ? "true" : undefined}
              onClick={() => onToggleFolder(f.key)}
              className={cn(
                "relative flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left text-[13px] leading-[18px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                "max-sm:min-h-11 pointer-coarse:min-h-11",
                isActiveFolder
                  ? "bg-nav-active pl-3 font-medium text-foreground"
                  : isExpanded
                    ? "bg-raised font-medium text-foreground"
                    : "font-normal text-muted-foreground hover:bg-state-hover hover:text-foreground",
              )}
            >
              {isActiveFolder ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-brass"
                />
              ) : null}
              {isExpanded ? (
                <ChevronDown aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-muted-foreground" />
              ) : (
                <ChevronRight aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0 text-muted-foreground" />
              )}
              <f.Icon aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
              <span title={f.label} className="min-w-0 flex-1 truncate">
                {f.label}
              </span>
              <span className="type-label shrink-0 tabular-nums text-muted-foreground">
                {f.unread ? "—" : f.count.toLocaleString()}
                <span className="sr-only"> {f.unread ? "not read" : f.count === 1 ? "note" : "notes"}</span>
              </span>
            </button>
          )}
          {isCustom && !isRenaming && folderRecord ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Folder actions for ${folderRecord.name}`}
                    className="shrink-0 max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                  />
                }
              >
                <Ellipsis aria-hidden strokeWidth={1.5} className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => onRenamingFolderIdChange(folderRecord.id)}>
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    setConfirmState({
                      kind: "delete-folder",
                      folderId: folderRecord.id,
                      folderName: folderRecord.name,
                      folderRev: folderRecord.rev,
                    })
                  }
                >
                  <Trash2 aria-hidden strokeWidth={1.5} /> Delete folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>

        {isExpanded ? (
          <div
            id={panelId}
            role="region"
            aria-label={`${f.label} notes`}
            className="mt-1.5 mb-2 flex flex-col gap-2 pl-1"
          >
            {f.key === "trash" && trashCount > 0 ? (
              <div className="flex justify-end px-1">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirmState({ kind: "empty-trash", count: trashCount })}
                  className="max-sm:min-h-11 pointer-coarse:min-h-11"
                >
                  <Trash2 aria-hidden strokeWidth={1.5} /> Empty trash
                </Button>
              </div>
            ) : null}

            <div className="relative">
              <label htmlFor={searchId} className="sr-only">
                Search in {f.label}
              </label>
              <Search
                aria-hidden
                strokeWidth={1.5}
                className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                ref={searchInputRef}
                id={searchId}
                type="search"
                placeholder={`Search in ${f.label}`}
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query.length > 0) {
                    e.preventDefault();
                    e.stopPropagation();
                    onQueryChange("");
                  }
                }}
                className="h-9 pl-8 pr-9 text-sm max-sm:min-h-11 max-sm:pr-12 max-sm:text-base pointer-coarse:min-h-11 pointer-coarse:pr-12"
              />
              {query.length > 0 ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => onQueryChange("")}
                  className="absolute top-1/2 right-1 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-state-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:right-0 max-sm:size-11 pointer-coarse:right-0 pointer-coarse:size-11"
                >
                  <X aria-hidden strokeWidth={1.5} className="size-3.5" />
                </button>
              ) : null}
            </div>

            <p role="status" aria-live="polite" className="type-label px-1 text-muted-foreground">
              {matched.length.toLocaleString()} {f.key === tradeFolderId ? (matched.length === 1 ? "trade" : "trades") : matched.length === 1 ? "note" : "notes"}
              {trimmedDeferred ? ` match “${trimmedDeferred}”` : ""}
              {f.key === tradeFolderId && data.tradesCapped ? " · your newest 20,000 trades" : ""}
              {data.notesCapped && (f.key === "all" || f.key === "favorites")
                ? " · your newest 500 notes"
                : ""}
            </p>

            {matched.length > 0 ? (
              <div
                ref={listScrollRef}
                data-slot="notebook-nav-list-scroll"
                onScroll={(e) => {
                  if (query.trim().length > 0 || trimmedDeferred || restoringScrollRef.current) return;
                  const container = e.currentTarget;
                  const containerTop = container.getBoundingClientRect().top;
                  const rows = container.querySelectorAll<HTMLElement>("li[data-entry-key]");
                  let anchorKey = visible[0]?.key ?? "";
                  let offsetTop = 0;
                  for (const row of rows) {
                    const rect = row.getBoundingClientRect();
                    if (rect.bottom > containerTop + 1) {
                      anchorKey = row.dataset.entryKey ?? anchorKey;
                      offsetTop = rect.top - containerTop;
                      break;
                    }
                  }
                  if (anchorKey) {
                    saveBrowseAnchor(f.key, {
                      entryKey: anchorKey,
                      offsetTop,
                      scrollTop: container.scrollTop,
                      windowStart: start,
                      windowEnd: end,
                    });
                  }
                }}
                className="flex max-h-[min(46dvh,420px)] flex-col gap-1 overflow-y-auto pr-0.5"
              >
                {pinnedActive ? (
                  <div
                    data-slot="notebook-nav-pinned-active"
                    className="mb-1 border-b border-hairline pb-1.5"
                  >
                    <NoteRowLink
                      entry={pinnedActive}
                      linkHref={mapHref(pinnedActive.href)}
                      isCurrent
                      pinnedLabel={`Current note · #${(activeIndex + 1).toLocaleString()} of ${matched.length.toLocaleString()}`}
                      onSelectNote={onSelectNote}
                    />
                  </div>
                ) : null}

                {remainingBefore > 0 ? (
                  <div className="flex flex-col items-stretch pb-1">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handlePrepend}
                      className="w-full max-sm:min-h-11 pointer-coarse:min-h-11"
                    >
                      Show earlier notes ({remainingBefore.toLocaleString()} above)
                    </Button>
                  </div>
                ) : null}

                <ul
                  role="list"
                  aria-label={`${f.label} notes`}
                  className="flex flex-col divide-y divide-hairline/40"
                >
                  {visible.map((entry) => {
                    const isCurrent = entry.href === currentHref;
                    return (
                      <li key={entry.key} data-entry-key={entry.key} className="py-0.5 transition-none first:pt-0 last:pb-0">
                        <NoteRowLink
                          entry={entry}
                          linkHref={mapHref(entry.href)}
                          isCurrent={isCurrent}
                          onSelectNote={onSelectNote}
                        />
                      </li>
                    );
                  })}
                </ul>

                {remainingAfter > 0 ? (
                  <div className="flex flex-col items-stretch gap-1 pt-2 pb-1">
                    <div ref={sentinelRef} aria-hidden="true" className="h-1 shrink-0" />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={onShowMore}
                      className="w-full max-sm:min-h-11 pointer-coarse:min-h-11"
                    >
                      Show more notes ({remainingAfter.toLocaleString()} remaining)
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 px-2 py-5 text-center">
                {f.unread ? <Unread what={`Your ${f.label.toLowerCase()}`} /> : <p className="type-label text-muted-foreground">
                  {trimmedDeferred
                    ? `No notes match “${trimmedDeferred}”.`
                    : f.key === "trash"
                      ? "The trash is empty."
                      : f.key === WEEKLY_FOLDER_KEY
                        ? "No weekly reviews yet. A week can be reviewed from its Friday."
                        : `No notes in ${f.label}.`}
                </p>}
                {trimmedDeferred ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => onQueryChange("")}
                    className="max-sm:min-h-11 pointer-coarse:min-h-11"
                  >
                    Clear search
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <nav
      aria-label="Notebook navigation"
      className="flex min-h-0 flex-1 flex-col gap-2"
    >
      {/* Header row */}
      <div data-tap-group className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline pb-2">
        <span className="type-card-title text-sm font-semibold text-foreground">Notes</span>
        <div className="flex items-center gap-1">
          {newNoteTarget ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={handleCreateNote}
              className="max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              <FilePlus aria-hidden strokeWidth={1.5} /> New note
            </Button>
          ) : null}
          {mode === "desktop" && onCollapseDesktop ? (
            <Button
              ref={hideDesktopButtonRef}
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Hide notes navigation"
              title="Hide notes navigation"
              onClick={onCollapseDesktop}
            >
              <PanelLeftClose aria-hidden strokeWidth={1.5} className="size-4" />
            </Button>
          ) : null}
          {mode === "sheet" && onCloseSheet ? (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close notes navigation"
              onClick={onCloseSheet}
              className="min-h-11 min-w-11"
            >
              <X aria-hidden strokeWidth={1.5} className="size-4" />
            </Button>
          ) : null}
        </div>
      </div>

      {error ? (
        <p role="alert" className="type-label shrink-0 px-1 text-warn">
          {error}
        </p>
      ) : null}

      {/* Folder accordion */}
      <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
        {items.slice(0, lastIndex).map(renderFolderRow)}
        <div role="separator" className="my-1.5 border-t border-hairline" />
        {items[lastIndex] ? renderFolderRow(items[lastIndex]!) : null}
      </div>

      {/* Footer: Add folder & Templates */}
      <div className="flex shrink-0 flex-col gap-1 border-t border-hairline pt-2">
        {addingFolder ? (
          <form
            className="flex flex-col gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const name = new FormData(e.currentTarget).get("name")?.toString() ?? "";
              startBusy(async () => {
                const res = await actions.createFolder(name);
                if (!res.ok) return setError(res.message);
                onAddingFolderChange(false);
                setError(null);
                onToggleFolder(res.id);
              });
            }}
          >
            <div className="flex items-center gap-1.5">
              <label htmlFor={`${baseId}-add-folder`} className="sr-only">
                Folder name
              </label>
              <Input
                id={`${baseId}-add-folder`}
                name="name"
                autoFocus
                maxLength={60}
                placeholder="Folder name"
                className="h-8 min-w-0 flex-1 text-sm max-sm:min-h-11 max-sm:text-base pointer-coarse:min-h-11"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    e.stopPropagation();
                    onAddingFolderChange(false);
                  }
                }}
              />
              <Button type="submit" size="sm" variant="secondary" disabled={busy}>
                Add
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-1">
            <button
              ref={addFolderButtonRef}
              type="button"
              onClick={() => onAddingFolderChange(true)}
              className="flex h-9 items-center gap-2 rounded-md px-2 text-[13px] leading-[18px] text-muted-foreground outline-none transition-colors hover:bg-state-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              <FolderPlus aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
              <span>Add folder</span>
            </button>
            <Link
              href={templatesHref as Route}
              onClick={onSelectNote ? () => onSelectNote("/notebook/templates") : undefined}
              className="flex h-9 items-center gap-2 rounded-md px-2 text-[13px] leading-[18px] text-muted-foreground outline-none transition-colors hover:bg-state-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              <FileText aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
              <span>Templates</span>
            </Link>
          </div>
        )}
      </div>

      {/* Confirmation dialogs for destructive actions */}
      {confirmState?.kind === "delete-folder" ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirmState(null)}
          title={`Delete “${confirmState.folderName}”?`}
          description="Its notes move to My notes. The folder itself can't be brought back."
          action="Delete folder"
          busy={busy}
          onConfirm={() =>
            handleRunMutation(
              () => actions.deleteFolder(confirmState.folderId, confirmState.folderRev),
              () => {
                if (expandedFolderKey === confirmState.folderId) {
                  onToggleFolder(freeFolder.id);
                }
              },
            )
          }
        />
      ) : null}
      {confirmState?.kind === "empty-trash" ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirmState(null)}
          title="Empty the trash?"
          description={`${confirmState.count} ${confirmState.count === 1 ? "note is" : "notes are"} deleted for good. This can't be undone.`}
          action="Empty trash"
          busy={busy}
          onConfirm={() => handleRunMutation(() => actions.emptyTrash(), () => forgetDeletedNotes(data.notes))}
        />
      ) : null}
    </nav>
  );
}

export function NotebookNav({
  items,
  entriesByFolder,
  activeFolderKey,
  currentHref,
  data,
  actions,
  templatesHref,
  resolveHref,
  hasOpenNote,
  desktopCollapsed,
  onDesktopCollapsedChange,
  mobileSheetOpen,
  onMobileSheetOpenChange,
  restoreDesktopTriggerRef,
  mobileTriggerRef,
  focusHideDesktopAfterExpandRef,
}: {
  items: readonly NotebookNavFolderItem[];
  entriesByFolder: Readonly<Record<string, readonly NotebookNavEntry[]>>;
  activeFolderKey: string;
  currentHref: string | null;
  data: NotebookData;
  actions: NotebookNavFolderActions;
  templatesHref: string;
  resolveHref?: (liveHref: string) => string;
  hasOpenNote: boolean;
  desktopCollapsed: boolean;
  onDesktopCollapsedChange: (collapsed: boolean) => void;
  mobileSheetOpen: boolean;
  onMobileSheetOpenChange: (open: boolean) => void;
  restoreDesktopTriggerRef: RefObject<HTMLButtonElement | null>;
  mobileTriggerRef: RefObject<HTMLButtonElement | null>;
  focusHideDesktopAfterExpandRef: MutableRefObject<boolean>;
}) {
  const isNarrow = useSyncExternalStore(subscribeNarrow, getIsNarrow, () => false);

  // Local expanded folder state kept independent from the open document so browsing another folder
  // never closes or remounts the active document.
  const [expandedFolderKey, setExpandedFolderKey] = useState<string | null>(activeFolderKey);
  const [prevActiveFolder, setPrevActiveFolder] = useState(activeFolderKey);
  if (prevActiveFolder !== activeFolderKey) {
    setPrevActiveFolder(activeFolderKey);
    setExpandedFolderKey(activeFolderKey);
  }

  const [query, setQuery] = useState("");
  const [windowByFolder, setWindowByFolder] = useState<Readonly<Record<string, WindowRange>>>({});
  const [searchLimit, setSearchLimit] = useState(INITIAL_VISIBLE_ROWS);
  const browseStateByFolderRef = useRef<Record<string, FolderBrowseAnchor>>({});

  // F5: Lifted inline-edit state so Escape priority is enforced deterministically inside the mobile sheet.
  const [addingFolder, setAddingFolder] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const addFolderButtonRef = useRef<HTMLButtonElement>(null);

  const queryRef = useRef(query);
  const addingFolderRef = useRef(addingFolder);
  const renamingFolderIdRef = useRef(renamingFolderId);
  useEffect(() => {
    queryRef.current = query;
  }, [query]);
  useEffect(() => {
    addingFolderRef.current = addingFolder;
  }, [addingFolder]);
  useEffect(() => {
    renamingFolderIdRef.current = renamingFolderId;
  }, [renamingFolderId]);

  const hideDesktopBtnRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const sheetSearchRef = useRef<HTMLInputElement>(null);
  const closingViaNavigateRef = useRef(false);
  const pendingFocusHrefRef = useRef<string | null>(null);

  const activeVisibleRange = expandedFolderKey
    ? (windowByFolder[expandedFolderKey] ?? INITIAL_WINDOW)
    : INITIAL_WINDOW;

  const restoreFolderWindow = useCallback(
    (folderKey: string) => {
      const anchor = browseStateByFolderRef.current[folderKey];
      const entries = entriesByFolder[folderKey] ?? [];
      const next = computeRestoredWindow(entries, anchor);
      setWindowByFolder((prev) => {
        const cur = prev[folderKey] ?? INITIAL_WINDOW;
        return cur.start === next.start && cur.end === next.end ? prev : { ...prev, [folderKey]: next };
      });
    },
    [entriesByFolder],
  );

  const handleToggleFolder = useCallback(
    (key: string) => {
      setExpandedFolderKey((prev) => {
        const next = prev === key ? null : key;
        if (next) restoreFolderWindow(next);
        return next;
      });
      setQuery("");
      setSearchLimit(INITIAL_VISIBLE_ROWS);
    },
    [restoreFolderWindow],
  );

  const handleQueryChange = useCallback(
    (next: string) => {
      setQuery(next);
      setSearchLimit(INITIAL_VISIBLE_ROWS);
      if (!next.trim() && expandedFolderKey) {
        restoreFolderWindow(expandedFolderKey);
      }
    },
    [expandedFolderKey, restoreFolderWindow],
  );

  const handleShowEarlier = useCallback(() => {
    if (!expandedFolderKey) return;
    setWindowByFolder((prev) => {
      const cur = prev[expandedFolderKey] ?? INITIAL_WINDOW;
      return {
        ...prev,
        [expandedFolderKey]: { start: Math.max(0, cur.start - LOAD_MORE_STEP), end: cur.end },
      };
    });
  }, [expandedFolderKey]);

  const handleShowMore = useCallback(() => {
    if (queryRef.current.trim().length > 0) {
      setSearchLimit((n) => n + LOAD_MORE_STEP);
    } else if (expandedFolderKey) {
      setWindowByFolder((prev) => {
        const cur = prev[expandedFolderKey] ?? INITIAL_WINDOW;
        return {
          ...prev,
          [expandedFolderKey]: { start: cur.start, end: cur.end + LOAD_MORE_STEP },
        };
      });
    }
  }, [expandedFolderKey]);

  const handleAddingFolderChange = useCallback((next: boolean) => {
    setAddingFolder(next);
    if (!next) {
      requestAnimationFrame(() => addFolderButtonRef.current?.focus({ preventScroll: true }));
    }
  }, []);

  const handleRenamingFolderIdChange = useCallback((next: string | null) => {
    const prevId = renamingFolderIdRef.current;
    setRenamingFolderId(next);
    if (next === null && prevId) {
      requestAnimationFrame(() => {
        const scope = sheetRef.current ?? document;
        scope
          .querySelector<HTMLButtonElement>(`button[data-folder-key="${CSS.escape(prevId)}"]`)
          ?.focus({ preventScroll: true });
      });
    }
  }, []);

  // F5: Destination-aware focus after note selection from mobile sheet — waits until the
  // target document (`currentHref`) actually commits rather than focusing the previous heading.
  useEffect(() => {
    const target = pendingFocusHrefRef.current;
    if (!target || currentHref !== target) return;
    pendingFocusHrefRef.current = null;
    focusNoteTitleHeading();
  }, [currentHref]);

  // Restore focus to Hide button after expanding desktop nav via Show notes navigation.
  useEffect(() => {
    if (!desktopCollapsed && focusHideDesktopAfterExpandRef.current) {
      focusHideDesktopAfterExpandRef.current = false;
      requestAnimationFrame(() => hideDesktopBtnRef.current?.focus({ preventScroll: true }));
    }
  }, [desktopCollapsed, focusHideDesktopAfterExpandRef]);

  const handleCollapseDesktop = useCallback(() => {
    onDesktopCollapsedChange(true);
    requestAnimationFrame(() => restoreDesktopTriggerRef.current?.focus({ preventScroll: true }));
  }, [onDesktopCollapsedChange, restoreDesktopTriggerRef]);

  // Close mobile sheet automatically when widening past 960px.
  useEffect(() => {
    if (!isNarrow && mobileSheetOpen) {
      onMobileSheetOpenChange(false);
    }
  }, [isNarrow, mobileSheetOpen, onMobileSheetOpenChange]);

  const sheetOpen = isNarrow && mobileSheetOpen;

  // Mutual exclusion with AppShell drawer, background inertness, body scroll lock, focus trap & Escape.
  useEffect(() => {
    if (!sheetOpen) return;

    // 1. If AppShell drawer is currently open, close it so both are never open simultaneously.
    const appMenu = document.getElementById("app-menu");
    if (appMenu?.getAttribute("role") === "dialog") {
      appMenu.querySelector<HTMLButtonElement>('button[aria-label="Close the menu"]')?.click();
    }

    // 2. Watch AppShell drawer: if it opens while the Notes sheet is open, close Notes sheet immediately.
    const mo =
      appMenu && typeof MutationObserver !== "undefined"
        ? new MutationObserver(() => {
            if (appMenu.getAttribute("role") === "dialog") {
              onMobileSheetOpenChange(false);
            }
          })
        : null;
    if (mo && appMenu) {
      mo.observe(appMenu, { attributes: true, attributeFilter: ["role"] });
    }

    // 3. Mark background shell chrome & main content inert, and lock body scroll.
    const inertTargets: Array<{ el: HTMLElement; prev: boolean }> = [];
    for (const sel of ["main", '[data-slot="top-bar"]', "#app-menu"]) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) {
        inertTargets.push({ el, prev: el.inert });
        el.inert = true;
      }
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // 4. Move focus into the sheet (search input if visible, else active link or close button).
    requestAnimationFrame(() => {
      const target =
        sheetSearchRef.current ??
        sheetRef.current?.querySelector<HTMLElement>("[aria-current='page']") ??
        sheetRef.current?.querySelector<HTMLElement>("button, a[href], input");
      target?.focus({ preventScroll: true });
    });

    // 5. F5 Capture-phase keydown with strict 4-step Escape priority:
    //    (1) open confirmation dialog/menu -> (2) inline Add/Rename folder -> (3) non-empty search -> (4) dismiss sheet.
    const onKeyDown = (event: KeyboardEvent) => {
      const isVisibleOpen = (el: Element) =>
        el.getBoundingClientRect().width > 0 && !el.hasAttribute("data-closed");
      const hasNestedOverlay =
        [...document.querySelectorAll('[role="menu"]')].some(isVisibleOpen) ||
        [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(
          (el) => el !== sheetRef.current && !sheetRef.current?.contains(el) && isVisibleOpen(el),
        );

      if (event.key === "Escape") {
        if (event.defaultPrevented || hasNestedOverlay) return;
        event.preventDefault();
        if (addingFolderRef.current) {
          handleAddingFolderChange(false);
          return;
        }
        if (renamingFolderIdRef.current) {
          handleRenamingFolderIdChange(null);
          return;
        }
        if (queryRef.current.trim().length > 0) {
          handleQueryChange("");
          sheetSearchRef.current?.focus({ preventScroll: true });
          return;
        }
        onMobileSheetOpenChange(false);
        return;
      }

      if (event.key !== "Tab" || hasNestedOverlay) return;
      const stops = [
        ...(sheetRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), [tabindex="0"]',
        ) ?? []),
      ].filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden");
      if (!stops.length) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const next = event.shiftKey
        ? at <= 0
          ? stops.length - 1
          : at - 1
        : at === stops.length - 1
          ? 0
          : at + 1;
      event.preventDefault();
      stops[next]?.focus();
    };

    document.addEventListener("keydown", onKeyDown, true);
    const triggerBtn = mobileTriggerRef.current;

    return () => {
      mo?.disconnect();
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      for (const { el, prev } of inertTargets) {
        el.inert = prev;
      }
      if (closingViaNavigateRef.current) {
        closingViaNavigateRef.current = false;
        // If user re-selected the already-open note, focus its heading immediately;
        // otherwise the `[currentHref]` effect focuses `#note-title` once navigation commits.
        if (pendingFocusHrefRef.current && pendingFocusHrefRef.current === currentHref) {
          pendingFocusHrefRef.current = null;
          focusNoteTitleHeading();
        }
      } else if (triggerBtn?.isConnected) {
        triggerBtn.focus({ preventScroll: true });
      }
    };
  }, [
    sheetOpen,
    onMobileSheetOpenChange,
    mobileTriggerRef,
    handleQueryChange,
    handleAddingFolderChange,
    handleRenamingFolderIdChange,
    currentHref,
  ]);

  const handleSelectNoteInSheet = useCallback(
    (targetLiveHref: string) => {
      pendingFocusHrefRef.current = targetLiveHref;
      closingViaNavigateRef.current = true;
      onMobileSheetOpenChange(false);
    },
    [onMobileSheetOpenChange],
  );

  const getBrowseAnchor = useCallback(
    (folderKey: string) => browseStateByFolderRef.current[folderKey],
    [],
  );
  const saveBrowseAnchor = useCallback((folderKey: string, anchor: FolderBrowseAnchor) => {
    browseStateByFolderRef.current[folderKey] = anchor;
  }, []);

  const sharedProps = {
    items,
    entriesByFolder,
    activeFolderKey,
    expandedFolderKey,
    onToggleFolder: handleToggleFolder,
    query,
    onQueryChange: handleQueryChange,
    visibleRange: activeVisibleRange,
    searchLimit,
    onShowEarlier: handleShowEarlier,
    onShowMore: handleShowMore,
    getBrowseAnchor,
    saveBrowseAnchor,
    currentHref,
    data,
    actions,
    templatesHref,
    resolveHref,
    addingFolder,
    onAddingFolderChange: handleAddingFolderChange,
    renamingFolderId,
    onRenamingFolderIdChange: handleRenamingFolderIdChange,
    addFolderButtonRef,
  };

  return (
    <>
      {/* Desktop (>=960px) collapsible 312px sticky pane */}
      {!desktopCollapsed ? (
        <aside
          data-slot="premium-notebook-nav"
          className="card-surface hidden min-h-0 flex-col rounded-[12px] p-3 min-[960px]:sticky min-[960px]:top-[var(--notebook-sticky-top,80px)] min-[960px]:z-10 min-[960px]:flex min-[960px]:max-h-[calc(100dvh-var(--notebook-sticky-top,80px)-1rem)]"
        >
          <NotebookNavSurface
            {...sharedProps}
            mode="desktop"
            onCollapseDesktop={handleCollapseDesktop}
            hideDesktopButtonRef={hideDesktopBtnRef}
          />
        </aside>
      ) : null}

      {/* Mobile (<960px) inline list on folder-only routes with no open note so screen is never blank */}
      {!hasOpenNote ? (
        <div
          data-slot="premium-notebook-nav-inline"
          className="card-surface flex min-h-0 flex-col rounded-[12px] p-3 min-[960px]:hidden"
        >
          <NotebookNavSurface {...sharedProps} mode="inline" />
        </div>
      ) : null}

      {/* Mobile (<960px) modal Notes sheet */}
      {sheetOpen && typeof document !== "undefined"
        ? createPortal(
            <div className="fixed inset-0 z-50 min-[960px]:hidden">
              <div
                aria-hidden="true"
                data-slot="premium-notebook-sheet-backdrop"
                onClick={() => onMobileSheetOpenChange(false)}
                className="fixed inset-0 bg-background/75 [html[data-theme=marble]_&]:bg-foreground/30"
              />
              <div
                ref={sheetRef}
                id="notebook-nav-sheet"
                data-slot="premium-notebook-sheet"
                role="dialog"
                aria-modal="true"
                aria-label="Notebook navigation"
                className="fixed inset-y-0 left-0 z-10 flex w-[320px] max-w-[min(340px,calc(100vw-2rem))] flex-col border-r border-hairline bg-surface p-3 shadow-pop outline-none"
              >
                <NotebookNavSurface
                  {...sharedProps}
                  mode="sheet"
                  onCloseSheet={() => onMobileSheetOpenChange(false)}
                  onSelectNote={handleSelectNoteInSheet}
                  searchInputRef={sheetSearchRef}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
