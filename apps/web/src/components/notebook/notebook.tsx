"use client";

import { hasUnresolvedDataFlag } from "@/lab/notebook-data";
import { sectionVerdict } from "@/lib/review/section-verdict";
import { GradeMark } from "@/components/grade-mark";
import { labExecutionStarsFor } from "@/lab/execution-stars-fixtures";
import { letterGrade } from "@chartemis/core";
import { PageTitle } from "@/components/shell/page-title";
import { ArrowLeft, ArrowUpRight, ChevronDown, Ellipsis, FilePlus, FileText, Folder, FolderPlus, NotebookPen, Star, Trash2, CalendarDays, ListChecks, Search } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { TemplatePicker, TemplateText } from "@/components/start-my-day/plan-tab";
import { EmptyState } from "@/components/states";
import { ReviewDocument } from "@/components/trade/trade-pane";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ViewModeSwitch } from "@/components/view-mode-switch";
import { cn } from "@/lib/utils";
import { useViewMode } from "@/lib/view-mode";
import {
  dayStrip,
  entryOf,
  folderCounts,
  FOLDERS,
  MEMO_TEMPLATE_BODY,
  NOTES,
  noteResult,
  notesIn,
  searchNotes,
  tradeOf,
  tradeStrip,
  type Figure,
  type FolderView,
  type NoteRow,
} from "@/lab/notebook-data";
import type { TradePageData } from "@/lab/trade-page-data";

export type NotebookSelection =
  /** `templates` opens the template picker on an empty note. */
  | { readonly kind: "note"; readonly id: string; readonly templates?: boolean }
  | { readonly kind: "folder"; readonly id: string };

const TONE: Record<Figure["tone"], string> = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground", neutral: "" };
const DAY_RESULT = { win: "Winning day", loss: "Losing day", breakeven: "Breakeven day" } as const;

const dayParam = (date: string) => `${Number(date.slice(8, 10))}-nov`;
export function noteHref(n: NoteRow): Route {
  if (n.tradeId) return `/lab/notebook/trade/${n.tradeId}` as Route;
  return `/lab/notebook/${n.folderId === "sessions-recap" ? "recap" : "day"}/${dayParam(n.date)}` as Route;
}

function SampleChip({ className }: { className?: string }) {
  return <span className={cn("type-micro rounded-sm bg-raised px-1.5 py-0.5 text-muted-foreground", className)}>Sample</span>;
}

// ---------- Folders (tree) ----------

interface FolderItem {
  readonly id: FolderView;
  readonly label: string;
  readonly Icon: typeof Folder;
}

const TREE: readonly FolderItem[] = [
  { id: "all", label: "All notes", Icon: FileText },
  { id: "favorites", label: "Favorites", Icon: Star },
  { id: "trade-notes", label: "Trade Notes", Icon: ListChecks },
  { id: "daily-journal", label: "Daily Journal", Icon: CalendarDays },
  { id: "sessions-recap", label: "Sessions Recap", Icon: NotebookPen },
  { id: "my-notes", label: "My notes", Icon: Folder },
  { id: "trash", label: "Trash", Icon: Trash2 },
];

/** Folders as an ARIA tree: one tab stop, arrows move, Enter or Space opens the folder. */
function FolderTree({ value, onChange, counts, className }: { value: FolderView; onChange: (v: FolderView) => void; counts: Record<string, number>; className?: string }) {
  const [focus, setFocus] = useState(() => Math.max(0, TREE.findIndex((f) => f.id === value)));
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const [adding, setAdding] = useState(false);
  const [custom, setCustom] = useState<string[]>([]);
  const nameId = useId();
  const move = (i: number) => {
    const next = (i + TREE.length) % TREE.length;
    setFocus(next);
    refs.current[next]?.focus();
  };
  const onKey = (e: KeyboardEvent, i: number) => {
    const keys: Record<string, () => void> = {
      ArrowDown: () => move(i + 1),
      ArrowUp: () => move(i - 1),
      Home: () => move(0),
      End: () => move(TREE.length - 1),
      Enter: () => onChange(TREE[i]!.id),
      " ": () => onChange(TREE[i]!.id),
    };
    const run = keys[e.key];
    if (run) {
      e.preventDefault();
      run();
    }
  };
  const item = (f: FolderItem, i: number) => (
    <div
      key={f.id}
      ref={(el) => {
        refs.current[i] = el;
      }}
      role="treeitem"
      aria-selected={value === f.id}
      tabIndex={focus === i ? 0 : -1}
      onClick={() => {
        setFocus(i);
        onChange(f.id);
      }}
      onKeyDown={(e) => onKey(e, i)}
      className={cn(
        "type-body flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
        value === f.id ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
      )}
    >
      <f.Icon aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
      <span className="flex-1">{f.label}</span>
      <span className="type-label tabular-nums text-muted-foreground">
        {counts[f.id] ?? 0}
        <span className="sr-only"> {(counts[f.id] ?? 0) === 1 ? "note" : "notes"}</span>
      </span>
    </div>
  );
  return (
    <nav aria-label="Notebook folders" className={cn("card-surface flex flex-col gap-1 self-start p-3", className)}>
      <div role="tree" aria-label="Folders" className="flex flex-col gap-1">
        {TREE.slice(0, -1).map(item)}
        <div role="none" className="my-1 border-t border-border" />
        {item(TREE[TREE.length - 1]!, TREE.length - 1)}
      </div>
      {custom.map((name) => (
        <p key={name} className="type-body flex h-9 items-center gap-2.5 px-2.5 text-muted-foreground">
          <Folder aria-hidden strokeWidth={1.5} className="size-4" /> {name} <span className="type-label">(lab: not saved)</span>
        </p>
      ))}
      {adding ? (
        <form
          className="flex items-center gap-2 px-1"
          onSubmit={(e) => {
            e.preventDefault();
            const name = new FormData(e.currentTarget).get("name")?.toString().trim();
            if (name) setCustom((c) => [...c, name]);
            setAdding(false);
          }}
        >
          <label htmlFor={nameId} className="sr-only">
            Folder name
          </label>
          <Input id={nameId} name="name" autoFocus className="h-8" placeholder="Folder name" onKeyDown={(e) => e.key === "Escape" && setAdding(false)} />
          <Button type="submit" size="sm" variant="secondary">
            Add
          </Button>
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
    </nav>
  );
}

// ---------- Note list ----------

/** The sections kept as text inside a list link: no nested buttons (the detail is on the note itself). */
function StarsSummary({ trade }: { trade: TradePageData }) {
  if (!trade.grades) return <span className="type-label text-muted-foreground">Not graded</span>;
  const passed = trade.grades.filter((g) => g.passed).length;
  const total = trade.grades.length;
  const automaticFail = trade.autoFail !== null;
  const { verdict, aPlus } = sectionVerdict({ passed, total, passMark: trade.passMark, automaticFail, unresolvedDataFlag: hasUnresolvedDataFlag(trade) });
  const letter = letterGrade({ verdict, aPlus, passed, total, passMark: trade.passMark, hardMiss: automaticFail, overRiskCap: false });
  return (
    <span className="type-label inline-flex items-center gap-1.5 text-muted-foreground">
      <GradeMark
        letter={letter}
        score={{ passed, total }}
        executionStars={labExecutionStarsFor(trade.slug)}
        discretionary={verdict === "discretionary"}
        detail={automaticFail ? "hard rule missed" : undefined}
        size="sm"
        align
      />
      {/* Q18: an automatic fail is a rule break; the ✕ says so, the words say why. */}
      {automaticFail ? <span>· Hard rule missed</span> : null}
    </span>
  );
}

function NoteList({ folder, selectedId, className }: { folder: FolderView; selectedId: string | null; className?: string }) {
  const mode = useViewMode((s) => s.mode);
  const [query, setQuery] = useState("");
  const searchId = useId();
  const notes = useMemo(() => searchNotes(query, notesIn(folder)), [folder, query]);
  const listRef = useRef<HTMLUListElement>(null);
  // Keep the open note in view inside the scrolling list.
  useEffect(() => {
    const list = listRef.current;
    list?.querySelector<HTMLElement>("[aria-current=page]")?.scrollIntoView({ block: "nearest" });
    if (list) list.dataset.scrolled = String(list.scrollTop > 0);
  }, [folder, selectedId]);
  const name = TREE.find((f) => f.id === folder)?.label ?? "Notes";
  return (
    <section aria-labelledby={`${searchId}-title`} className={cn("card-surface flex min-h-0 flex-col gap-3 self-start p-3 xl:sticky xl:top-4", className)}>
      <h2 id={`${searchId}-title`} className="type-card-title px-1">
        {name}
      </h2>
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search notes
        </label>
        <Search aria-hidden strokeWidth={1.5} className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id={searchId} type="search" placeholder="Search notes" className="h-9 pl-8" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      <p role="status" aria-live="polite" className="type-label px-1 text-muted-foreground">
        {notes.length} {notes.length === 1 ? "note" : "notes"}
        {query.trim() ? ` match “${query.trim()}”` : ""}
      </p>
      {notes.length ? (
        <ul
          ref={listRef}
          role="list"
          aria-label={`${name} notes`}
          onScroll={(e) => {
            e.currentTarget.dataset.scrolled = String(e.currentTarget.scrollTop > 0);
          }}
          className="flex max-h-[calc(100dvh-14rem)] scroll-pt-8 scroll-pb-8 flex-col gap-0.5 overflow-y-auto pb-8 [mask-image:linear-gradient(to_bottom,black_calc(100%-2rem),transparent)] data-[scrolled=true]:[mask-image:linear-gradient(to_bottom,transparent,black_2rem,black_calc(100%-2rem),transparent)]"
        >
          {notes.map((n) => {
            const result = noteResult(n, mode);
            const t = tradeOf(n);
            const current = n.id === selectedId;
            return (
              <li key={n.id}>
                <Link
                  href={noteHref(n)}
                  aria-current={current ? "page" : undefined}
                  className={cn(
                    "flex flex-col gap-1 rounded-md px-2.5 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    current ? "bg-raised" : "hover:bg-raised",
                  )}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={cn("text-sm", current && "font-medium")}>{n.title}</span>
                    {result ? <span className={cn("type-label shrink-0 tabular-nums", TONE[result.tone])}>{result.value}</span> : null}
                  </span>
                  <span className="flex items-center gap-2">
                    {t ? <StarsSummary trade={t} /> : null}
                    {!t && !result ? <span className="type-label text-muted-foreground">No trades</span> : null}
                    {n.sample ? <SampleChip className={current ? "bg-surface" : undefined} /> : null}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="type-label px-1 py-6 text-center text-muted-foreground">{query.trim() ? "No notes match." : "No notes here yet."}</p>
      )}
    </section>
  );
}

// ---------- Editor ----------

function Strip({ hero, heroLabel, figures, action, children }: { hero: ReactNode; heroLabel: string; figures: readonly Figure[]; action?: ReactNode; children?: ReactNode }) {
  return (
    <section aria-label="Note summary" className="flex flex-col gap-4 rounded-lg bg-raised p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="type-label text-muted-foreground">{heroLabel}</span>
          {hero}
        </div>
        {action}
      </div>
      {figures.length ? (
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          {figures.map((f) => (
            <div key={f.label} className="flex flex-col gap-0.5">
              <dt className="type-label text-muted-foreground">
                {f.hint ? (
                  <Tooltip>
                    <TooltipTrigger className="cursor-help rounded-sm underline decoration-dotted underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {f.label}
                    </TooltipTrigger>
                    <TooltipContent>{f.hint}</TooltipContent>
                  </Tooltip>
                ) : (
                  f.label
                )}
              </dt>
              <dd className={cn("text-sm font-semibold tabular-nums", f.mono && "font-mono", TONE[f.tone])}>{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
    </section>
  );
}

function NoteHeader({ title, meta, sample, favorite, onFavorite, onTrash }: { title: string; meta: string; sample?: boolean; favorite?: boolean; onFavorite?: () => void; onTrash?: () => void }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="note-title" className="flex items-center gap-2 type-section-title">
          {title} {sample ? <SampleChip /> : null}
        </h2>
        <p className="type-label text-muted-foreground">{meta}</p>
      </div>
      {onFavorite ? (
        <div className="flex items-center gap-1.5 in-data-[design=premium]:max-sm:gap-3 in-data-[design=premium]:sm:pointer-coarse:gap-4">
          <Button variant="secondary" size="icon" aria-label="Favorite" aria-pressed={favorite} onClick={onFavorite}>
            <Star aria-hidden strokeWidth={1.5} className={cn(favorite && "fill-current")} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="secondary" size="icon" aria-label="More actions" />}>
              <Ellipsis aria-hidden strokeWidth={1.5} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onTrash}>
                <Trash2 aria-hidden strokeWidth={1.5} /> Move to trash
              </DropdownMenuItem>
              <DropdownMenuItem disabled>Export (Phase 5)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      ) : null}
    </header>
  );
}

function Missing({ label }: { label: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-2 text-[13px]">
      <span>{label}</span>
      <span className="text-muted-foreground">Not recorded</span>
    </div>
  );
}

function SessionReview({ date, link }: { date: string; link?: ReactNode }) {
  return (
    <section aria-labelledby={`review-${date}`} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={`review-${date}`} className="type-card-title">
          Session review
        </h3>
        {link}
      </div>
      <p className="type-label text-muted-foreground">Written on Today when the day is closed. The fixtures hold no review text for this day.</p>
      <div className="flex flex-col">
        <Missing label="Session review" />
        <Missing label="Mood (1–10)" />
        <Missing label="Sleep (1–10)" />
        <Missing label="Confidence (1–10)" />
      </div>
    </section>
  );
}

function TradeStrip({ trade }: { trade: TradePageData }) {
  const mode = useViewMode((s) => s.mode);
  const strip = tradeStrip(trade, mode);
  return (
    <Strip
      heroLabel={`Net result · ${strip.hero.unit}`}
      hero={<p className={cn("type-kpi tabular-nums", TONE[strip.hero.tone])}>{strip.hero.value}</p>}
      figures={strip.figures}
      action={
        <Link href={`/lab/trade/${trade.slug}` as Route} className={buttonVariants()}>
          View trade details <ArrowUpRight aria-hidden strokeWidth={1.5} />
        </Link>
      }
    />
  );
}

function DayStripView({ date }: { date: string }) {
  const mode = useViewMode((s) => s.mode);
  const s = dayStrip(date, mode);
  return (
    <Strip
      heroLabel={s.hero ? `Day result · ${s.hero.unit}` : "Day result"}
      hero={
        s.hero ? (
          <p className={cn("type-kpi tabular-nums", TONE[s.hero.tone])}>{s.hero.value}</p>
        ) : (
          <p className="type-body text-muted-foreground">No trades this day</p>
        )
      }
      figures={s.figures}
      action={
        // A no-trade day has no card in Trades, so there is nothing to open.
        s.trades ? (
          <Link href={`/lab/trades/day#day-${Number(date.slice(8, 10))}` as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
            View in Trades <ArrowUpRight aria-hidden strokeWidth={1.5} />
          </Link>
        ) : undefined
      }
    >
      {s.trades ? (
        <p className="type-label text-muted-foreground">
          {s.trades} {s.trades === 1 ? "trade" : "trades"} · {s.wins} W / {s.breakevens} BE / {s.losses} L ·{" "}
          <span className={cn(s.result === "win" ? "text-laurel" : s.result === "loss" ? "text-terracotta" : "text-foreground")}>{DAY_RESULT[s.result!]}</span>{" "}
          (summed net R, ±0.1R is breakeven)
        </p>
      ) : null}
    </Strip>
  );
}

function NoteEditor({
  note,
  favorite,
  onFavorite,
  onTrash,
  trashed,
  templatesOpen,
}: {
  note: NoteRow;
  favorite: boolean;
  onFavorite: () => void;
  onTrash: () => void;
  trashed: boolean;
  templatesOpen: boolean;
}) {
  const trade = tradeOf(note);
  const entry = entryOf(note);
  const isRecap = note.folderId === "sessions-recap";
  const dayNote = NOTES.find((n) => n.folderId === "daily-journal" && n.date === note.date);
  const recapNote = NOTES.find((n) => n.folderId === "sessions-recap" && n.date === note.date);
  if (trashed) {
    return <EmptyState title="Moved to trash" description="Lab only: nothing is deleted. Reload the page to bring the note back." />;
  }
  return (
    <>
      <NoteHeader
        title={note.title}
        meta={
          trade
            ? note.body.kind === "empty"
              ? "Trade note · Not reviewed yet"
              : "Trade note · Saved"
            : isRecap
              ? "Sessions Recap · Day finished"
              : entry && entry.finishedAt === null
                ? `Daily Journal · In progress${entry.planDoneAt ? ` · plan done ${entry.planDoneAt.slice(11, 16)}` : ""}`
                : "Daily Journal · Day finished"
        }
        sample={note.sample}
        favorite={favorite}
        onFavorite={onFavorite}
        onTrash={onTrash}
      />
      {trade ? <TradeStrip trade={trade} /> : <DayStripView date={note.date} />}
      {!isRecap ? <RichTextToolbar /> : null}
      {trade && note.body.kind === "empty" ? (
        <EmptyTradeNote templatesOpen={templatesOpen} />
      ) : trade ? (
        <ReviewDocument trade={trade} />
      ) : isRecap ? (
        <SessionReview
          date={note.date}
          link={
            dayNote ? (
              <Link href={noteHref(dayNote)} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Open the day journal
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="flex flex-col gap-6">
          <section aria-labelledby={`memo-${note.date}`} className="flex flex-col gap-2">
            <h3 id={`memo-${note.date}`} className="type-card-title">
              Plan
            </h3>
            <p className="type-label text-muted-foreground">{entry?.memo ? null : "Sample: the Pre-Market Bias Memo template (audit rubric §3), unfilled. The fixtures hold no plan text."}</p>
            <div className="rounded-md bg-surface p-4">
              <TemplateText body={entry?.memo ?? MEMO_TEMPLATE_BODY} />
            </div>
          </section>
          <SessionReview
            date={note.date}
            link={
              recapNote ? (
                <Link href={noteHref(recapNote)} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  Open the session recap
                </Link>
              ) : null
            }
          />
        </div>
      )}
    </>
  );
}

/** An unreviewed trade's note: empty until a template or the review fills it. */
function EmptyTradeNote({ templatesOpen }: { templatesOpen: boolean }) {
  const [open, setOpen] = useState(templatesOpen);
  return (
    <>
      <div className="flex min-h-48 flex-col items-start gap-3 rounded-md bg-surface px-4 py-3">
        <p className="type-body text-muted-foreground">Execute with conviction. Journal with clarity.</p>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Use a template
        </Button>
      </div>
      <TemplatePicker folder="trade" open={open} onOpenChange={setOpen} />
    </>
  );
}

function NewNoteButton() {
  const [clicked, setClicked] = useState(false);
  return (
    <div className="flex flex-col items-center gap-2">
      <Button onClick={() => setClicked(true)}>
        <FilePlus aria-hidden strokeWidth={1.5} /> New note
      </Button>
      {clicked ? (
        <p role="status" className="type-label text-muted-foreground">
          Lab only: notes are not saved yet (Phase 4).
        </p>
      ) : null}
    </div>
  );
}

// ---------- Page body ----------

export function Notebook({ selection }: { selection: NotebookSelection }) {
  const counts = folderCounts();
  const selected = selection.kind === "note" ? NOTES.find((n) => n.id === selection.id) : undefined;
  const initialFolder: FolderView =
    selection.kind === "folder" ? selection.id : (FOLDERS.find((f) => f.id === selected?.folderId)?.id ?? "all");
  const [folder, setFolder] = useState<FolderView>(initialFolder);
  const [favorites, setFavorites] = useState<ReadonlySet<string>>(new Set());
  const [trashed, setTrashed] = useState<ReadonlySet<string>>(new Set());
  const [browsingMobile, setBrowsingMobile] = useState(!selected);
  const liveCounts: Record<string, number> = { ...counts, favorites: favorites.size, trash: trashed.size };
  const folderName = TREE.find((f) => f.id === folder)?.label ?? "Notes";
  const showingNoteMobile = Boolean(selected) && !browsingMobile;

  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[230px_300px_minmax(0,1fr)]">
      <nav aria-label="Notebook folders" className="card-surface hidden flex-wrap items-center gap-1 p-2 lg:col-span-2 lg:flex xl:hidden">
        {TREE.map((f) => {
          const active = f.id === folder;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={active}
              onClick={() => setFolder(f.id)}
              className={cn(
                "type-label inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "bg-raised font-medium text-foreground" : "text-muted-foreground hover:bg-raised hover:text-foreground",
              )}
            >
              <f.Icon aria-hidden strokeWidth={1.5} className="size-3.5 shrink-0" />
              <span>{f.label}</span>
              <span className="tabular-nums text-muted-foreground">{liveCounts[f.id] ?? 0}</span>
            </button>
          );
        })}
      </nav>
      <FolderTree value={folder} onChange={setFolder} counts={liveCounts} className={cn("lg:max-xl:hidden", showingNoteMobile && "max-lg:hidden")} />
      <NoteList folder={folder} selectedId={selected?.id ?? null} className={cn(showingNoteMobile && "max-lg:hidden")} />
      <article aria-labelledby="note-title" className={cn("card-surface flex min-w-0 flex-col gap-5 p-5", !showingNoteMobile && "max-lg:hidden")}>
        {selected ? (
          <>
            <button
              type="button"
              onClick={() => setBrowsingMobile(true)}
              className="type-label inline-flex min-h-10 items-center gap-1.5 self-start rounded-md text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
              Back to {folderName}
            </button>
            <NoteEditor
              note={selected}
              favorite={favorites.has(selected.id)}
              onFavorite={() =>
                setFavorites((f) => {
                  const next = new Set(f);
                  if (next.has(selected.id)) next.delete(selected.id);
                  else next.add(selected.id);
                  return next;
                })
              }
              onTrash={() => setTrashed((t) => new Set(t).add(selected.id))}
              trashed={trashed.has(selected.id)}
              templatesOpen={selection.kind === "note" && (selection.templates ?? false)}
            />
          </>
        ) : (
          <>
            <h2 id="note-title" className="sr-only">
              My notes
            </h2>
            <EmptyState
              title="No notes in My notes"
              description="Your own notes go here: ideas, lessons, anything that is not a trade or a day."
              action={<NewNoteButton />}
            />
          </>
        )}
      </article>
    </div>
  );
}

/** The page frame: breadcrumb, title, account and view mode (design-direction §2.1). */
export function NotebookHeader() {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <PageTitle title="Notebook" icon={<NotebookPen />} />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary">
          FTMO 100k · Challenge <ChevronDown aria-hidden strokeWidth={1.5} />
        </Button>
        <ViewModeSwitch />
      </div>
    </div>
  );
}
