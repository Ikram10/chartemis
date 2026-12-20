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
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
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
import { Input } from "@/components/ui/input";
import type { CreatedResult, NotebookResult } from "@/lib/notebook/actions";
import type { NotebookData } from "@/lib/notebook/data";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import {
  computeVisibleWindow,
  filterFolderEntries,
  INITIAL_VISIBLE_ROWS,
  LOAD_MORE_STEP,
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
  onSelectNote?: () => void;
}) {
  return (
    <Link
      href={linkHref}
      prefetch={false}
      aria-current={isCurrent ? "page" : undefined}
      onClick={onSelectNote}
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
  readonly visibleLimit: number;
  readonly onShowMore: () => void;
  readonly scrollTopByFolderRef: MutableRefObject<Record<string, number>>;
  readonly currentHref: string | null;
  readonly data: NotebookData;
  readonly actions: NotebookNavFolderActions;
  readonly templatesHref: string;
  readonly resolveHref?: (liveHref: string) => string;
  readonly mode: "desktop" | "sheet" | "inline";
  readonly onCollapseDesktop?: () => void;
  readonly hideDesktopButtonRef?: RefObject<HTMLButtonElement | null>;
  readonly onCloseSheet?: () => void;
  readonly onSelectNote?: () => void;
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
  visibleLimit,
  onShowMore,
  scrollTopByFolderRef,
  currentHref,
  data,
  actions,
  templatesHref,
  resolveHref,
  mode,
  onCollapseDesktop,
  hideDesktopButtonRef,
  onCloseSheet,
  onSelectNote,
  searchInputRef,
}: NavSurfaceProps) {
  const router = useRouter();
  const baseId = useId();
  const [busy, startBusy] = useTransition();
  const [addingFolder, setAddingFolder] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<
    | { kind: "delete-folder"; folderId: string; folderName: string; folderRev: number }
    | { kind: "empty-trash"; count: number }
    | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  const listScrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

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

  const { visible, pinnedActive, activeIndex, remaining } = useMemo(
    () => computeVisibleWindow(matched, visibleLimit, currentHref),
    [matched, visibleLimit, currentHref],
  );

  // Restore saved scroll position when expanding a folder, clearing search, or re-opening the pane/sheet.
  const trimmedDeferred = deferredQuery.trim();
  useEffect(() => {
    if (!expandedFolderKey) return;
    const el = listScrollRef.current;
    if (!el) return;
    if (!trimmedDeferred) {
      const saved = scrollTopByFolderRef.current[expandedFolderKey] ?? 0;
      el.scrollTop = saved;
    } else {
      el.scrollTop = 0;
    }
  }, [expandedFolderKey, trimmedDeferred, mode, scrollTopByFolderRef]);

  // Progressive reveal via IntersectionObserver sentinel inside the expanded list scroll container.
  useEffect(() => {
    if (remaining <= 0) return;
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
  }, [remaining, onShowMore, expandedFolderKey, trimmedDeferred]);

  const handleCreateNote = () => {
    if (!newNoteTarget) return;
    startBusy(async () => {
      const res = await actions.createNote(newNoteTarget.id);
      if (!res.ok) return setError(res.message);
      setError(null);
      onSelectNote?.();
      router.push(mapHref(`/notebook/note/${res.id}`));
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
      setRenamingFolderId(null);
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
                    e.stopPropagation();
                    setRenamingFolderId(null);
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
                {f.count.toLocaleString()}
                <span className="sr-only"> {f.count === 1 ? "note" : "notes"}</span>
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
                <DropdownMenuItem onClick={() => setRenamingFolderId(folderRecord.id)}>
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
                className="h-9 pl-8 pr-8 text-sm max-sm:min-h-11 max-sm:text-base pointer-coarse:min-h-11"
              />
              {query.length > 0 ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => onQueryChange("")}
                  className="absolute top-1/2 right-1.5 inline-flex size-7 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground outline-none hover:bg-state-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:size-9 pointer-coarse:size-9"
                >
                  <X aria-hidden strokeWidth={1.5} className="size-3.5" />
                </button>
              ) : null}
            </div>

            <p role="status" aria-live="polite" className="type-label px-1 text-muted-foreground">
              {matched.length.toLocaleString()} {matched.length === 1 ? "note" : "notes"}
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
                  if (!trimmedDeferred) {
                    scrollTopByFolderRef.current[f.key] = e.currentTarget.scrollTop;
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

                <ul
                  role="list"
                  aria-label={`${f.label} notes`}
                  className="flex flex-col divide-y divide-hairline/40"
                >
                  {visible.map((entry) => {
                    const isCurrent = entry.href === currentHref;
                    return (
                      <li key={entry.key} className="py-0.5 first:pt-0 last:pb-0">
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

                {remaining > 0 ? (
                  <div className="flex flex-col items-stretch gap-1 pt-2 pb-1">
                    <div ref={sentinelRef} aria-hidden="true" className="h-1 shrink-0" />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={onShowMore}
                      className="w-full max-sm:min-h-11 pointer-coarse:min-h-11"
                    >
                      Show more notes ({remaining.toLocaleString()} remaining)
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 px-2 py-5 text-center">
                <p className="type-label text-muted-foreground">
                  {trimmedDeferred
                    ? `No notes match “${trimmedDeferred}”.`
                    : f.key === "trash"
                      ? "The trash is empty."
                      : f.key === WEEKLY_FOLDER_KEY
                        ? "No weekly reviews yet. A week can be reviewed from its Friday."
                        : `No notes in ${f.label}.`}
                </p>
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
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-hairline pb-2">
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
                setAddingFolder(false);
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
                    e.stopPropagation();
                    setAddingFolder(false);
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
              type="button"
              onClick={() => setAddingFolder(true)}
              className="flex h-9 items-center gap-2 rounded-md px-2 text-[13px] leading-[18px] text-muted-foreground outline-none transition-colors hover:bg-state-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              <FolderPlus aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
              <span>Add folder</span>
            </button>
            <Link
              href={templatesHref as Route}
              onClick={onSelectNote}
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
          onConfirm={() => handleRunMutation(() => actions.emptyTrash())}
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
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_ROWS);
  const scrollTopByFolderRef = useRef<Record<string, number>>({});
  const queryRef = useRef(query);
  useEffect(() => {
    queryRef.current = query;
  }, [query]);

  const hideDesktopBtnRef = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const sheetSearchRef = useRef<HTMLInputElement>(null);
  const closingViaNavigateRef = useRef(false);

  const handleToggleFolder = useCallback((key: string) => {
    setExpandedFolderKey((prev) => (prev === key ? null : key));
    setQuery("");
    setVisibleLimit(INITIAL_VISIBLE_ROWS);
  }, []);

  const handleQueryChange = useCallback((next: string) => {
    setQuery(next);
    setVisibleLimit(INITIAL_VISIBLE_ROWS);
  }, []);

  const handleShowMore = useCallback(() => {
    setVisibleLimit((n) => n + LOAD_MORE_STEP);
  }, []);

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

    // 5. Capture-phase keydown: Escape clears search first, then dismisses sheet; Tab traps inside sheet.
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
        if (queryRef.current.trim().length > 0) {
          handleQueryChange("");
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
        focusNoteTitleHeading();
      } else if (triggerBtn?.isConnected) {
        triggerBtn.focus({ preventScroll: true });
      }
    };
  }, [sheetOpen, onMobileSheetOpenChange, mobileTriggerRef, handleQueryChange]);

  const handleSelectNoteInSheet = useCallback(() => {
    closingViaNavigateRef.current = true;
    onMobileSheetOpenChange(false);
  }, [onMobileSheetOpenChange]);

  const sharedProps = {
    items,
    entriesByFolder,
    activeFolderKey,
    expandedFolderKey,
    onToggleFolder: handleToggleFolder,
    query,
    onQueryChange: handleQueryChange,
    visibleLimit,
    onShowMore: handleShowMore,
    scrollTopByFolderRef,
    currentHref,
    data,
    actions,
    templatesHref,
    resolveHref,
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
