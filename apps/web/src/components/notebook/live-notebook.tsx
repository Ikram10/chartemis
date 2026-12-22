"use client";

import { ArrowLeft, CalendarCheck, CalendarDays, Ellipsis, History, FilePlus, FileText, Folder, FolderPlus, ListChecks, NotebookPen, PanelLeft, PanelLeftOpen, Search, Star, Trash2, type LucideIcon } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from "react";
import { RatingCell } from "@/components/trades/rating-cell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { dayResult } from "@chartemis/core";
import { formatR, pairLabel, roundTo } from "@/lib/format";
import type { NotebookData, NoteFolder } from "@/lib/notebook/data";
import type { TradeListRow } from "@/lib/trades/mapping";
import { weekLabels } from "@/lib/review/week";
import { cn } from "@/lib/utils";
import type { CreatedResult, NotebookResult } from "@/lib/notebook/actions";
import { Unread } from "@/components/unread";
import { dayOf, WEEKLY_FOLDER } from "./shared";
import { NotebookNav } from "./notebook-nav";

/**
 * The live Notebook's frame (4E-i, design-direction §2.7): folders as an ARIA tree, the note list
 * with search, and the open note. Built like the approved lab screen; the folders and notes are
 * yours (0024), Trade Notes lists your trades, and Daily Journal and Sessions Recap list your
 * journal days (0022).
 */

export type NotebookView = { readonly kind: "folder"; readonly key: string } | { readonly kind: "note"; readonly id: string } | { readonly kind: "trade"; readonly id: string } | { readonly kind: "day"; readonly day: string } | { readonly kind: "recap"; readonly day: string };

export interface FolderActions {
  readonly createFolder: (name: string) => Promise<CreatedResult>;
  readonly createNote: (folderId: string) => Promise<CreatedResult>;
  readonly saveFolder: (id: string, rev: number, input: { name: string; defaultTemplateId: string | null }) => Promise<NotebookResult>;
  readonly deleteFolder: (id: string, rev: number) => Promise<NotebookResult>;
  readonly emptyTrash: () => Promise<NotebookResult>;
}

interface Entry {
  readonly key: string;
  readonly href: Route;
  readonly title: string;
  readonly preview: string;
  /** For sorting, newest first. */
  readonly sortKey: string;
  readonly figure?: { readonly text: string; readonly tone: string } | null;
  readonly trade?: TradeListRow;
  readonly sub?: string;
}

const ICON: Record<NoteFolder["kind"], LucideIcon> = { trade: ListChecks, day: CalendarDays, recap: NotebookPen, free: Folder, backtest: History, custom: Folder };
const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

// Making a formatter is slow (it took 2.5 of the 2.9 s to open 20,000 notes), so one is kept per time zone.
const dayFormats = new Map<string, Intl.DateTimeFormat>();
const longDay = (at: string, timeZone: string) => {
  let format = dayFormats.get(timeZone);
  if (!format) dayFormats.set(timeZone, (format = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: timeZone })));
  return format.format(new Date(at));
};
export const dayLabel = (day: string) => longDay(`${day}T12:00:00Z`, "UTC");
export const tradeTitle = (t: Pick<TradeListRow, "symbol" | "openedAt">, timeZone: string | null) =>
  `${pairLabel(t.symbol)} · ${longDay(t.openedAt, timeZone ?? "UTC")}`;

/** Every list the tree can open, built from the data once. */
function buildEntries(data: NotebookData): Record<string, Entry[]> {
  const byKind = (k: NoteFolder["kind"]) => data.folders.find((f) => f.kind === k)!;
  const notesByTrade = new Map(data.notes.filter((n) => n.tradeId).map((n) => [n.tradeId!, n]));
  const tradeEntry = (t: TradeListRow): Entry => {
    const note = notesByTrade.get(t.id);
    const live = t.tradeType === "live";
    return {
      key: `trade-${t.id}`,
      href: `/notebook/trade/${t.id}` as Route,
      title: tradeTitle(t, data.timeZone),
      preview: note && !note.trashedAt ? note.text : "",
      sortKey: t.openedAt,
      figure: live && t.r !== null && t.rStatus === "ok" ? { text: formatR(t.r), tone: t.result ? TONE[t.result] : "" } : null,
      trade: t,
      sub: live ? undefined : "Missed trade",
    };
  };
  const noteEntry = (n: NotebookData["notes"][number]): Entry => {
    const trade = n.tradeId ? (data.trades.find((t) => t.id === n.tradeId) ?? data.noteTrades.find((t) => t.id === n.tradeId)) : undefined;
    if (trade) return { ...tradeEntry(trade), preview: n.text, key: `note-${n.id}` };
    return {
      key: `note-${n.id}`,
      href: (n.tradeId ? `/notebook/trade/${n.tradeId}` : `/notebook/note/${n.id}`) as Route,
      title: n.title.trim() || (n.tradeId ? "Trade note" : "Untitled"),
      preview: n.text,
      sortKey: n.updatedAt,
    };
  };
  const days = [...data.days];
  if (data.today && !days.some((d) => d.day === data.today)) days.unshift({ day: data.today, hasPlan: false, closed: false });
  // Each day's net R from the trades that closed in it (as Trades counts them), coloured by the day result.
  const dayFigure = (day: string) => {
    // On Today's and Progress's accounts (active, not backtest; Q152), not the header's selection.
    const ofDay = data.dayTrades.filter((t) => t.closedAt && dayOf(t.closedAt, data.timeZone) === day);
    const result = dayResult(ofDay.filter((t) => t.rStatus === "ok").map((t) => t.r), data.dayBreakevenR);
    const { r } = sumR(ofDay);
    return r === null ? null : { text: formatR(r), tone: result ? TONE[result] : "" };
  };
  const dayEntries: Entry[] = days
    .filter((d) => d.hasPlan || d.closed || d.day === data.today)
    .map((d) => ({ key: `day-${d.day}`, href: `/notebook/day/${d.day}` as Route, title: dayLabel(d.day), preview: d.planPreview ?? "", sortKey: `${d.day}T23:59:59Z`, figure: dayFigure(d.day), sub: d.hasPlan ? (d.closed ? "Plan · day closed" : "Plan") : d.closed ? "No plan · day closed" : "No plan yet" }));
  const recapEntries: Entry[] = days
    .filter((d) => d.closed)
    .map((d) => ({ key: `recap-${d.day}`, href: `/notebook/recap/${d.day}` as Route, title: dayLabel(d.day), preview: d.recapPreview ?? "", sortKey: `${d.day}T23:59:58Z`, figure: dayFigure(d.day), sub: "Day closed" }));
  const weeklyEntries: Entry[] = (data.weeklyReviews ?? []).map((w) => ({ key: `week-${w.week}`, href: w.href as Route, title: weekLabels(w.week).label, preview: w.text, sortKey: `${w.week}T00:00:00Z`, sub: weekLabels(w.week).rangeLabel }));
  const live = data.notes.filter((n) => !n.trashedAt);
  const own = (folderId: string) => live.filter((n) => n.folderId === folderId).map(noteEntry);
  const out: Record<string, Entry[]> = {
    all: [...live.filter((n) => !n.tradeId || n.text.trim()).map(noteEntry), ...dayEntries.filter((d) => d.sub?.startsWith("Plan")), ...recapEntries, ...weeklyEntries],
    favorites: live.filter((n) => n.favorite).map(noteEntry),
    trash: data.notes.filter((n) => n.trashedAt).map((n) => ({ ...noteEntry(n), href: (n.tradeId ? `/notebook/trade/${n.tradeId}` : `/notebook/note/${n.id}`) as Route })),
    [byKind("trade").id]: data.trades.map(tradeEntry),
    [byKind("day").id]: dayEntries,
    [byKind("recap").id]: recapEntries,
  };
  for (const f of data.folders) if (f.kind === "free" || f.kind === "backtest" || f.kind === "custom") out[f.id] = own(f.id);
  // Weekly reviews (audit P1-2): read from the reviews themselves; each opens its own page.
  out[WEEKLY_FOLDER] = weeklyEntries;
  for (const k of Object.keys(out)) out[k]!.sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : 0));
  return out;
}

/** The folder a view sits in (a note's own folder; a trade in Trade Notes; a day in its journal folder). */
export function folderKeyOf(view: NotebookView, data: NotebookData): string {
  const kind = (k: NoteFolder["kind"]) => data.folders.find((f) => f.kind === k)?.id ?? "all";
  if (view.kind === "folder") return view.key;
  // A trade not in Trade Notes (a backtest trade, V1.2 P0-1 decision 3) sits under All notes.
  if (view.kind === "trade") return data.trades.some((t) => t.id === view.id) ? kind("trade") : "all";
  if (view.kind === "day") return kind("day");
  if (view.kind === "recap") return kind("recap");
  const n = data.notes.find((x) => x.id === view.id);
  return n?.trashedAt ? "trash" : (n?.folderId ?? "all");
}

interface TreeItem {
  readonly key: string;
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly count: number;
  readonly unread?: boolean;
}

function FolderTree({
  items,
  value,
  actions,
  templatesHref,
  resolveHref,
  className,
}: {
  items: readonly TreeItem[];
  value: string;
  actions: FolderActions;
  templatesHref: string;
  resolveHref?: (href: string) => string;
  className?: string;
}) {
  const router = useRouter();
  const [focus, setFocus] = useState(() => Math.max(0, items.findIndex((f) => f.key === value)));
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const nameId = useId();
  const mapHref = (h: string) => (resolveHref ? resolveHref(h) : h) as Route;
  const open = (i: number) => router.push(mapHref(items[i]!.key === "all" ? "/notebook" : `/notebook/folder/${items[i]!.key}`));
  const move = (i: number) => {
    const next = (i + items.length) % items.length;
    setFocus(next);
    refs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const keys: Record<string, () => void> = { ArrowDown: () => move(i + 1), ArrowUp: () => move(i - 1), Home: () => move(0), End: () => move(items.length - 1), Enter: () => open(i), " ": () => open(i) };
    const run = keys[e.key];
    if (run) {
      e.preventDefault();
      run();
    }
  };
  const item = (f: TreeItem, i: number) => (
    <div
      key={f.key}
      ref={(el) => {
        refs.current[i] = el;
      }}
      role="treeitem"
      aria-selected={value === f.key}
      tabIndex={focus === i ? 0 : -1}
      onClick={() => {
        setFocus(i);
        open(i);
      }}
      onKeyDown={(e) => onKey(e, i)}
      className={cn(
        "type-body flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        value === f.key ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
      )}
    >
      <f.Icon aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{f.label}</span>
      <span className="type-label tabular-nums text-muted-foreground">
        {f.unread ? "—" : f.count}
        <span className="sr-only"> {f.count === 1 ? "note" : "notes"}</span>
      </span>
    </div>
  );
  const last = items.length - 1;
  return (
    <nav aria-label="Notebook folders" className={cn("card-surface flex flex-col gap-1 self-start p-3", className)}>
      <div role="tree" aria-label="Folders" className="flex flex-col gap-1">
        {items.slice(0, last).map(item)}
        <div role="none" className="my-1 border-t border-border" />
        {item(items[last]!, last)}
      </div>
      {adding ? (
        <form
          className="flex flex-col gap-1 px-1"
          onSubmit={(e) => {
            e.preventDefault();
            const name = new FormData(e.currentTarget).get("name")?.toString() ?? "";
            startBusy(async () => {
              const res = await actions.createFolder(name);
              if (!res.ok) return setError(res.message);
              setAdding(false);
              setError(null);
              router.push(mapHref(`/notebook/folder/${res.id}`));
            });
          }}
        >
          <div className="flex items-center gap-2">
            <label htmlFor={nameId} className="sr-only">
              Folder name
            </label>
            <Input
              id={nameId}
              name="name"
              autoFocus
              maxLength={60}
              placeholder="Folder name"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${nameId}-error` : undefined}
              onKeyDown={(e) => e.key === "Escape" && setAdding(false)}
            />
            <Button type="submit" size="sm" variant="secondary" disabled={busy}>
              Add
            </Button>
          </div>
          {error ? (
            <p id={`${nameId}-error`} className="type-label text-warn">
              {error}
            </p>
          ) : null}
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="type-body flex h-9 items-center gap-2.5 rounded-md px-2.5 text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FolderPlus aria-hidden strokeWidth={1.5} className="size-4" /> Add folder
        </button>
      )}
      <Link
        href={templatesHref as Route}
        className="type-body flex h-9 items-center gap-2.5 rounded-md px-2.5 text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <FileText aria-hidden strokeWidth={1.5} className="size-4" /> Templates
      </Link>
    </nav>
  );
}

function ConfirmDialog({ open, onOpenChange, title, description, action, onConfirm, busy }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: string; action: string; onConfirm: () => void; busy: boolean }) {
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

function ListHeader({ name, folder, data, actions, count, resolveHref }: { name: string; folder: string; data: NotebookData; actions: FolderActions; count: number; resolveHref?: (href: string) => string }) {
  const router = useRouter();
  const mapHref = (h: string) => (resolveHref ? resolveHref(h) : h) as Route;
  const f = data.folders.find((x) => x.id === folder);
  const [confirm, setConfirm] = useState<"delete" | "empty" | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const renameId = useId();
  const free = data.folders.find((x) => x.kind === "free")!;
  // New notes go in this folder when it holds your own notes; from All notes or Favorites, in My notes.
  const target = f && (f.kind === "free" || f.kind === "custom") ? f : folder === "all" || folder === "favorites" ? free : null;
  const run = (work: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) =>
    startBusy(async () => {
      const res = await work();
      if (!res.ok) return setError(res.message ?? null);
      setError(null);
      setConfirm(null);
      setRenaming(false);
      after?.();
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-2 px-1">
      <div className="flex items-center justify-between gap-2">
        {renaming && f ? (
          <form
            className="flex flex-1 items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const nm = new FormData(e.currentTarget).get("name")?.toString() ?? "";
              run(() => actions.saveFolder(f.id, f.rev, { name: nm, defaultTemplateId: f.defaultTemplateId }));
            }}
          >
            <label htmlFor={renameId} className="sr-only">
              Folder name
            </label>
            <Input id={renameId} name="name" defaultValue={f.name} autoFocus maxLength={60} onKeyDown={(e) => e.key === "Escape" && setRenaming(false)} />
            <Button type="submit" size="sm" variant="secondary" disabled={busy}>
              Save
            </Button>
          </form>
        ) : (
          <h2 className="type-card-title min-w-0 truncate">{name}</h2>
        )}
        <div className="flex shrink-0 items-center gap-1">
          {target ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() =>
                startBusy(async () => {
                  const res = await actions.createNote(target.id);
                  if (!res.ok) return setError(res.message);
                  router.push(mapHref(`/notebook/note/${res.id}`));
                })
              }
            >
              <FilePlus aria-hidden strokeWidth={1.5} /> New note
            </Button>
          ) : null}
          {folder === "trash" && count ? (
            <Button size="sm" variant="outline" onClick={() => setConfirm("empty")}>
              <Trash2 aria-hidden strokeWidth={1.5} /> Empty trash
            </Button>
          ) : null}
          {f?.kind === "custom" && !renaming ? (
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="secondary" size="icon" aria-label="Folder actions" />}>
                <Ellipsis aria-hidden strokeWidth={1.5} />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setRenaming(true)}>Rename</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setConfirm("delete")}>
                  <Trash2 aria-hidden strokeWidth={1.5} /> Delete folder
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
      {error ? (
        <p role="alert" className="type-label text-warn">
          {error}
        </p>
      ) : null}
      {f ? (
        <ConfirmDialog
          open={confirm === "delete"}
          onOpenChange={(o) => !o && setConfirm(null)}
          title={`Delete “${f.name}”?`}
          description="Its notes move to My notes. The folder itself can't be brought back."
          action="Delete folder"
          busy={busy}
          onConfirm={() => run(() => actions.deleteFolder(f.id, f.rev), () => router.push(mapHref(`/notebook/folder/${free.id}`)))}
        />
      ) : null}
      <ConfirmDialog
        open={confirm === "empty"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Empty the trash?"
        description={`${count} ${count === 1 ? "note is" : "notes are"} deleted for good. This can't be undone.`}
        action="Empty trash"
        busy={busy}
        onConfirm={() => run(() => actions.emptyTrash())}
      />
    </div>
  );
}

function NoteList({ entries, name, folder, data, actions, currentHref, resolveHref, className }: { entries: readonly Entry[]; name: string; folder: string; data: NotebookData; actions: FolderActions; currentHref: string | null; resolveHref?: (href: string) => string; className?: string }) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const q = query.trim().toLowerCase();
  const shown = useMemo(() => (q ? entries.filter((e) => e.title.toLowerCase().includes(q) || e.preview.toLowerCase().includes(q)) : entries), [entries, q]);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest" });
  }, [folder, currentHref]);
  const tradeFolder = data.folders.find((f) => f.kind === "trade")?.id;
  return (
    <section aria-labelledby={`${searchId}-title`} className={cn("card-surface flex min-h-0 flex-col gap-3 self-start p-3 xl:sticky xl:top-20", className)}>
      <span id={`${searchId}-title`} className="sr-only">
        {name}
      </span>
      <ListHeader name={name} folder={folder} data={data} actions={actions} count={entries.length} resolveHref={resolveHref} />
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search notes
        </label>
        <Search aria-hidden strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id={searchId} type="search" placeholder="Search notes" className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p role="status" aria-live="polite" className="type-label px-1 text-muted-foreground">
        {shown.length} {shown.length === 1 ? "note" : "notes"}
        {q ? ` match “${query.trim()}”` : ""}
        {folder === tradeFolder && data.tradesCapped ? " · your newest 20,000 trades" : ""}
        {data.notesCapped && (folder === "all" || folder === "favorites") ? " · your newest 500 notes" : ""}
      </p>
      {shown.length ? (
        <ul ref={listRef} role="list" aria-label={`${name} notes`} className="flex max-h-[calc(100dvh-16rem)] flex-col gap-0.5 overflow-y-auto pb-2">
          {shown.map((e) => {
            const current = e.href === currentHref;
            const linkHref = (resolveHref ? resolveHref(e.href) : e.href) as Route;
            return (
              <li key={e.key}>
                <Link
                  href={linkHref}
                  aria-current={current ? "page" : undefined}
                  className={cn("flex flex-col gap-1 rounded-md px-2.5 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring", current ? "bg-raised" : "hover:bg-raised")}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("min-w-0 truncate text-sm", current && "font-medium")}>{e.title}</span>
                    {/* R stays visible in privacy (Q49): the list shows R only, never money. */}
                    {e.figure ? <span className={cn("type-label shrink-0 tabular-nums", e.figure.tone)}>{e.figure.text}</span> : null}
                  </span>
                  {e.trade ? (
                    <span className="flex items-center gap-2">
                      {e.sub ? <span className="type-label text-muted-foreground">{e.sub}</span> : <RatingCell t={e.trade} linkUngraded={false} />}
                    </span>
                  ) : e.sub ? (
                    <span className="type-label text-muted-foreground">{e.sub}</span>
                  ) : null}
                  {e.preview.trim() ? <span className="type-label line-clamp-1 text-muted-foreground">{e.preview}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : folder === WEEKLY_FOLDER && data.weeklyReviews === null ? (
        <Unread what="Your weekly reviews" className="px-1 py-6 text-center" />
      ) : (
        <p className="type-label px-1 py-6 text-center text-muted-foreground">{q ? "No notes match." : folder === "trash" ? "The trash is empty." : folder === WEEKLY_FOLDER ? "No weekly reviews yet. A week can be reviewed from its Friday." : "No notes here yet."}</p>
      )}
    </section>
  );
}

export function NotebookFrame({
  data,
  view,
  actions,
  templatesHref = "/notebook/templates",
  premiumDocument = false,
  unifiedNavigation = false,
  resolveHref,
  children,
}: {
  data: NotebookData;
  view: NotebookView;
  actions: FolderActions;
  templatesHref?: string;
  /** S3A default-off premium document canvas & dynamic sticky header offset (F4). */
  premiumDocument?: boolean;
  /** S3B default-off unified 312px collapsible navigation pane & <960px modal Notes sheet. */
  unifiedNavigation?: boolean;
  /** Optional fixture-only href resolver to keep S3A/S3B lab navigation inside `/lab/*` (F7). */
  resolveHref?: (liveHref: string) => string;
  children: ReactNode;
}) {
  // Switch offsets with the header CSS before the resize callback measures it.
  const stickyOffsets = "[--notebook-sticky-top:var(--notebook-mobile-top,56px)] md:[--notebook-sticky-top:var(--notebook-desktop-top,80px)]";
  const frameRef = useRef<HTMLDivElement>(null);
  const [desktopNavCollapsed, setDesktopNavCollapsed] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const restoreDesktopTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const focusHideDesktopAfterExpandRef = useRef(false);

  useEffect(() => {
    if (!premiumDocument && !unifiedNavigation) return;
    const frame = frameRef.current;
    if (!frame) return;
    const updateStickyTop = () => {
      const isMd = window.matchMedia("(min-width: 768px)").matches;
      if (isMd) {
        // At >=768px TopBar is static and PageHeader is sticky at top: 0 (F4).
        const pageHeader = frame.parentElement?.querySelector<HTMLElement>("[data-stuck], .md\\:sticky");
        const h = pageHeader ? Math.ceil(pageHeader.getBoundingClientRect().height) : 80;
        frame.style.setProperty("--notebook-desktop-top", `${h}px`);
      } else {
        // Below 768px TopBar is sticky (h-14 = 56px) and PageHeader is static (F4).
        const topBar = document.querySelector<HTMLElement>('[data-slot="top-bar"]');
        const h = topBar ? Math.ceil(topBar.getBoundingClientRect().height) : 56;
        frame.style.setProperty("--notebook-mobile-top", `${h}px`);
      }
    };
    updateStickyTop();
    const ro = new ResizeObserver(updateStickyTop);
    const pageHeader = frame.parentElement?.querySelector<HTMLElement>("[data-stuck], .md\\:sticky");
    if (pageHeader) ro.observe(pageHeader);
    const topBar = document.querySelector<HTMLElement>('[data-slot="top-bar"]');
    if (topBar) ro.observe(topBar);
    window.addEventListener("resize", updateStickyTop);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", updateStickyTop);
    };
  }, [premiumDocument, unifiedNavigation]);

  const entries = useMemo(() => buildEntries(data), [data]);
  const folder = folderKeyOf(view, data);
  const current = view.kind === "folder" ? null : view.kind === "note" ? (data.notes.find((n) => n.id === view.id)?.tradeId ? `/notebook/trade/${data.notes.find((n) => n.id === view.id)!.tradeId}` : `/notebook/note/${view.id}`) : `/notebook/${view.kind}/${view.kind === "trade" ? view.id : view.day}`;
  const builtIn = (["trade", "day", "recap", "free", "backtest"] as const).map((k) => data.folders.find((f) => f.kind === k)!).filter(Boolean);
  const custom = data.folders.filter((f) => f.kind === "custom");
  const items: TreeItem[] = [
    { key: "all", label: "All notes", Icon: FileText, count: entries.all?.length ?? 0 },
    { key: "favorites", label: "Favorites", Icon: Star, count: entries.favorites?.length ?? 0 },
    ...builtIn.slice(0, 3).map((f) => ({ key: f.id, label: f.name, Icon: ICON[f.kind], count: entries[f.id]?.length ?? 0 })),
    { key: WEEKLY_FOLDER, label: "Weekly reviews", Icon: CalendarCheck, count: entries[WEEKLY_FOLDER]?.length ?? 0, unread: data.weeklyReviews === null },
    ...[...builtIn.slice(3), ...custom].map((f) => ({ key: f.id, label: f.name, Icon: ICON[f.kind], count: entries[f.id]?.length ?? 0 })),
    { key: "trash", label: "Trash", Icon: Trash2, count: entries.trash?.length ?? 0 },
  ];
  const name = items.find((i) => i.key === folder)?.label ?? "Notes";
  const hasOpenNote = view.kind !== "folder";
  const rawFolderHref = folder === "all" ? "/notebook" : `/notebook/folder/${folder}`;
  const folderHref = (resolveHref ? resolveHref(rawFolderHref) : rawFolderHref) as Route;

  if (unifiedNavigation) {
    const folderCount = entries[folder]?.length ?? 0;
    const showTopBar = hasOpenNote || desktopNavCollapsed;
    return (
      <div
        ref={frameRef}
        data-slot="premium-notebook-workspace"
        data-nav-collapsed={desktopNavCollapsed ? "true" : "false"}
        className={cn(
          stickyOffsets,
          "grid grid-cols-1 items-start gap-4",
          !desktopNavCollapsed && "min-[960px]:grid-cols-[312px_minmax(0,1fr)]",
        )}
      >
        <NotebookNav
          items={items}
          entriesByFolder={entries}
          activeFolderKey={folder}
          currentHref={current}
          data={data}
          actions={actions}
          templatesHref={templatesHref}
          resolveHref={resolveHref}
          hasOpenNote={hasOpenNote}
          desktopCollapsed={desktopNavCollapsed}
          onDesktopCollapsedChange={setDesktopNavCollapsed}
          mobileSheetOpen={mobileSheetOpen}
          onMobileSheetOpenChange={setMobileSheetOpen}
          restoreDesktopTriggerRef={restoreDesktopTriggerRef}
          mobileTriggerRef={mobileTriggerRef}
          focusHideDesktopAfterExpandRef={focusHideDesktopAfterExpandRef}
        />
        <article
          aria-labelledby="note-title"
          data-slot={premiumDocument ? "premium-notebook-document" : undefined}
          className={cn(
            "card-surface flex min-w-0 flex-col",
            premiumDocument ? "gap-4 rounded-[12px] px-6 py-5 max-sm:px-4 max-sm:py-4" : "gap-5 p-5",
            !hasOpenNote && "max-[959.98px]:hidden",
          )}
        >
          {showTopBar ? (
            <div
              className={cn(
                "flex flex-wrap items-center gap-2",
                !desktopNavCollapsed && "min-[960px]:hidden",
                !hasOpenNote && "max-[959.98px]:hidden",
              )}
            >
              {hasOpenNote ? (
                <Button
                  ref={mobileTriggerRef}
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-haspopup="dialog"
                  aria-expanded={mobileSheetOpen}
                  aria-controls="notebook-nav-sheet"
                  onClick={() => setMobileSheetOpen(true)}
                  className="min-[960px]:hidden max-sm:min-h-11 pointer-coarse:min-h-11"
                >
                  <PanelLeft aria-hidden strokeWidth={1.5} className="size-4" />
                  <span>Notes · {name}</span>
                  <span className="tabular-nums text-muted-foreground">({folderCount.toLocaleString()})</span>
                </Button>
              ) : null}
              {desktopNavCollapsed ? (
                <Button
                  ref={restoreDesktopTriggerRef}
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    focusHideDesktopAfterExpandRef.current = true;
                    setDesktopNavCollapsed(false);
                  }}
                  className="hidden min-[960px]:inline-flex"
                >
                  <PanelLeftOpen aria-hidden strokeWidth={1.5} className="size-4" />
                  <span>Show notes navigation</span>
                  <span className="text-muted-foreground">· {name}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
          {children}
        </article>
      </div>
    );
  }

  return (
    <div ref={frameRef} className={cn(stickyOffsets, "grid grid-cols-1 items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[230px_300px_minmax(0,1fr)] 2xl:grid-cols-[250px_340px_minmax(0,1fr)]")}>
      {/* Between lg and xl (1024–1279px) folders sit in a compact bar so the note list and TipTap editor get two full columns. */}
      <nav aria-label="Notebook folders" className="card-surface hidden flex-wrap items-center gap-1 p-2 lg:col-span-2 lg:flex xl:hidden">
        {items.map((f) => {
          const rawHref = f.key === "all" ? "/notebook" : `/notebook/folder/${f.key}`;
          const href = (resolveHref ? resolveHref(rawHref) : rawHref) as Route;
          const active = f.key === folder;
          return (
            <Link
              key={f.key}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "type-label inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
              )}
            >
              <f.Icon aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
              <span>{f.label}</span>
              <span className="tabular-nums text-muted-foreground">{f.unread ? "—" : f.count}</span>
            </Link>
          );
        })}
        <Link
          href={templatesHref as Route}
          className="type-label ml-auto inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <FileText aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
          <span>Templates</span>
        </Link>
      </nav>
      <FolderTree key={folder} items={items} value={folder} actions={actions} templatesHref={templatesHref} resolveHref={resolveHref} className={cn("lg:max-xl:hidden", hasOpenNote && "max-lg:hidden")} />
      <NoteList entries={entries[folder] ?? []} name={name} folder={folder} data={data} actions={actions} currentHref={current} resolveHref={resolveHref} className={cn(hasOpenNote && "max-lg:hidden")} />
      <article
        aria-labelledby="note-title"
        data-slot={premiumDocument ? "premium-notebook-document" : undefined}
        className={cn(
          "card-surface flex min-w-0 flex-col",
          premiumDocument ? "gap-4 rounded-[12px] px-6 py-5 max-sm:px-4 max-sm:py-4" : "gap-5 p-5",
          !hasOpenNote && "max-lg:hidden",
        )}
      >
        {hasOpenNote ? (
          <Link
            href={folderHref}
            className={cn(
              "type-label inline-flex min-h-10 items-center gap-1.5 self-start rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:hidden",
              premiumDocument && "max-sm:min-h-11 pointer-coarse:min-h-11",
            )}
          >
            <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
            Back to {name}
          </Link>
        ) : null}
        {children}
      </article>
    </div>
  );
}

/** Net R summed over trades with an R, rounded only for display. */
export function sumR(trades: readonly Pick<TradeListRow, "tradeType" | "rStatus" | "r">[]): { r: number | null; withR: number } {
  const withR = trades.filter((t) => t.tradeType === "live" && t.rStatus === "ok" && t.r !== null);
  return { r: withR.length ? roundTo(withR.reduce((s, t) => s + t.r!, 0), 10) : null, withR: withR.length };
}
