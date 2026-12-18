"use client";

import { dayResult, instrumentWords, templateToDoc, type Instrument, type NoteDoc } from "@chartemis/core";
import { ArrowUpRight, Ellipsis, FolderInput, RotateCcw, Star, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type MutableRefObject, type ReactNode } from "react";
import { AttachmentGallery } from "@/components/attachments/attachment-gallery";
import { EmptyState } from "@/components/states";
import { TemplateText } from "@/components/start-my-day/plan-tab";
import { RatingCell } from "@/components/trades/rating-cell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { CURRENCY_SYMBOL } from "@/lib/accounts/model";
import { formatPips } from "@/components/trade/price-format";
import { formatR } from "@/lib/format";
import type { NotebookResult } from "@/lib/notebook/actions";
import type { DayTrade, JournalDayFull, NoteFolder, NoteTemplate, OpenNote } from "@/lib/notebook/data";
import type { TradeListRow } from "@/lib/trades/mapping";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { dayLabel, sumR, tradeTitle } from "./live-notebook";
import { NoteEditor } from "./note-editor";
import { RichEditor } from "./rich-editor";
import { TemplateDialog } from "./template-dialog";
import type { SaveNoteAction } from "./use-note-save";

export interface NoteActions {
  readonly saveNote: SaveNoteAction;
  readonly setFavorite: (id: string, favorite: boolean, rev: number) => Promise<NotebookResult>;
  readonly setTrashed: (id: string, trashed: boolean, rev: number, tradeId: string | null) => Promise<NotebookResult>;
  readonly deleteNote: (id: string, rev: number, tradeId: string | null) => Promise<NotebookResult>;
}

export type SaveDayAction = (
  day: string,
  rev: number,
  input: { plan: string | null; mood: number | null; sleep: number | null; confidence: number | null; note: string | null },
) => Promise<{ ok: true; rev: number } | { ok: false; message: string; conflict?: boolean }>;

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

/** A note's latest rev: what saves return, and a newer one when the page brings it. */
function useLatestRev(rev: number): MutableRefObject<number> {
  const ref = useRef(rev);
  useEffect(() => {
    if (rev > ref.current) ref.current = rev;
  }, [rev]);
  return ref;
}

const choices = (templates: readonly NoteTemplate[]) => templates.map((t) => ({ id: t.id, name: t.name, body: t.body }));

function Header({ title, meta, children }: { title: ReactNode; meta: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 id="note-title" className="type-section-title min-w-0 break-words">
          {title}
        </h2>
        <p className="type-label text-muted-foreground">{meta}</p>
      </div>
      {children ? <div className="flex items-center gap-1.5 in-data-[design=premium]:max-sm:gap-3 in-data-[design=premium]:sm:pointer-coarse:gap-4">{children}</div> : null}
    </header>
  );
}

interface Figure {
  readonly label: string;
  readonly value: string;
  readonly tone?: string;
  readonly mono?: boolean;
}

function Strip({ heroLabel, hero, figures, action, children }: { heroLabel: string; hero: ReactNode; figures: readonly Figure[]; action?: ReactNode; children?: ReactNode }) {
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
              <dt className="type-label text-muted-foreground">{f.label}</dt>
              <dd className={cn("text-sm font-semibold tabular-nums", f.mono && "font-mono", f.tone)}>{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {children}
    </section>
  );
}

function ConfirmDelete({ open, onOpenChange, onConfirm, busy }: { open: boolean; onOpenChange: (o: boolean) => void; onConfirm: () => void; busy: boolean }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete this note for good?</DialogTitle>
          <DialogDescription>It can&apos;t be brought back.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="outline" disabled={busy} onClick={onConfirm}>
            <Trash2 aria-hidden strokeWidth={1.5} /> Delete for good
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A trashed note: read only, with Restore and Delete for good. */
function Trashed({ note, actions, after }: { note: OpenNote; actions: NoteActions; after: () => void }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = (work: () => Promise<NotebookResult>, done: () => void) =>
    start(async () => {
      const res = await work();
      if (!res.ok) return setError(res.message);
      setConfirm(false);
      done();
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 rounded-md bg-raised px-4 py-3">
        <p className="type-body flex-1">This note is in the trash.</p>
        <Button size="sm" variant="outline" className="bg-surface" disabled={busy} onClick={() => run(() => actions.setTrashed(note.id, false, note.rev, note.tradeId), () => {})}>
          <RotateCcw aria-hidden strokeWidth={1.5} /> Restore
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden strokeWidth={1.5} /> Delete for good
        </Button>
      </div>
      {error ? (
        <p role="alert" className="type-label text-warn">
          {error}
        </p>
      ) : null}
      <RichEditor initial={note.body} readOnly label="Note (in the trash, read only)" />
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} busy={busy} onConfirm={() => run(() => actions.deleteNote(note.id, note.rev, note.tradeId), after)} />
    </div>
  );
}

function NoteMenu({
  note,
  folders,
  actions,
  onMove,
  folderId = note.folderId,
  revRef,
}: {
  note: OpenNote;
  folders: readonly NoteFolder[];
  actions: NoteActions;
  onMove?: (folderId: string) => void;
  /** The folder it is in now (a move updates it before the list refreshes). */
  folderId?: string;
  /** The note's latest rev, shared with its editor. */
  revRef: MutableRefObject<number>;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(note.favorite);
  const targets = folders.filter((f) => (f.kind === "free" || f.kind === "custom") && f.id !== folderId);
  const run = (work: (rev: number) => Promise<NotebookResult>, onError?: () => void) =>
    start(async () => {
      const res = await work(revRef.current);
      if (!res.ok) {
        onError?.();
        return setError(res.message);
      }
      revRef.current = res.rev;
      setError(null);
      router.refresh();
    });
  return (
    <>
      {error ? (
        <span role="alert" className="type-label text-warn">
          {error}
        </span>
      ) : null}
      <Button
        variant="secondary"
        size="icon"
        aria-label="Favorite"
        aria-pressed={favorite}
        disabled={busy}
        onClick={() => {
          const prev = favorite;
          setFavorite(!prev);
          run((rev) => actions.setFavorite(note.id, !prev, rev), () => setFavorite(prev));
        }}
      >
        <Star aria-hidden strokeWidth={1.5} className={cn(favorite && "fill-current")} />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="secondary" size="icon" aria-label="More actions" disabled={busy} />}>
          <Ellipsis aria-hidden strokeWidth={1.5} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {onMove
            ? targets.map((f) => (
                <DropdownMenuItem key={f.id} onClick={() => onMove(f.id)}>
                  <FolderInput aria-hidden strokeWidth={1.5} /> Move to {f.name}
                </DropdownMenuItem>
              ))
            : null}
          <DropdownMenuItem onClick={() => run((rev) => actions.setTrashed(note.id, true, rev, note.tradeId))}>
            <Trash2 aria-hidden strokeWidth={1.5} /> Move to trash
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/**
 * One of your own notes: a title, the editor, favourite, move and trash. A backtest session's note
 * (0027) stays in Backtesting (no Move) and links to its session.
 */
export function OwnNotePane({
  note,
  folders,
  templates,
  actions,
  sessionHref = note.sessionId ? `/backtest/${note.sessionId}` : null,
}: {
  note: OpenNote;
  folders: readonly NoteFolder[];
  templates: readonly NoteTemplate[];
  actions: NoteActions;
  /** The session's page, for a session note (the lab passes its own). */
  sessionHref?: string | null;
}) {
  const router = useRouter();
  const [folderId, setFolderId] = useState(note.folderId);
  const folder = folders.find((f) => f.id === folderId);
  const revRef = useLatestRev(note.rev);
  if (note.trashedAt) {
    return (
      <>
        <Header title={note.title.trim() || "Untitled"} meta={`${folder?.name ?? "Note"} · In the trash`} />
        <Trashed note={note} actions={actions} after={() => router.push("/notebook/folder/trash" as Route)} />
      </>
    );
  }
  return (
    <>
      <NoteEditor
        meta={note.sessionMeta ? `${folder?.name ?? "Backtesting"} · ${note.sessionMeta}` : (folder?.name ?? "Note")}
        // A move is a save from the editor, with its latest text and rev (server review, 28 Nov).
        headerActions={
          <>
            {sessionHref ? (
              <Link href={sessionHref as Route} className={buttonVariants({ variant: "outline", size: "sm" })}>
                Open the session
              </Link>
            ) : null}
            <NoteMenu note={note} folders={folders} actions={actions} folderId={folderId} revRef={revRef} onMove={note.sessionId ? undefined : setFolderId} />
          </>
        }
        key={note.id}
        id={note.id}
        rev={note.rev}
        revRef={revRef}
        folderId={folderId}
        tradeId={null}
        sessionId={note.sessionId}
        title={note.title}
        body={note.body}
        templates={choices(templates.filter((t) => t.kind === "note"))}
        defaultTemplateId={folder?.defaultTemplateId ?? null}
        save={actions.saveNote}
        withTitle
        label="Note"
      />
      <AttachmentGallery owner={{ kind: "note", id: note.id }} className="max-w-[80ch]" />
    </>
  );
}

const capital = (w: string) => `${w[0]!.toUpperCase()}${w.slice(1)}`;

/** The trade's figures for the strip, in the view mode (R stays visible in privacy; money doesn't). */
function useTradeFigures(trade: TradeListRow, currency: string) {
  const mode = useViewMode((s) => s.mode);
  const symbol = CURRENCY_SYMBOL[currency as keyof typeof CURRENCY_SYMBOL] ?? "";
  const hasR = trade.rStatus === "ok" && trade.r !== null;
  const tone = trade.result ? TONE[trade.result] : "";
  const money = (v: number) => (mode === "privacy" ? MASK : formatMoney(v, symbol));
  const hero =
    trade.tradeType === "missed" || trade.net === null
      ? { label: "Missed trade", text: "Not taken", tone: "" }
      : trade.tradeType === "sample"
        ? { label: "Sample trade · net", text: money(trade.net), tone: "" }
      : mode === "currency" || !hasR
        ? { label: "Net result", text: money(trade.net), tone: hasR ? tone : "" }
        : { label: "Net result · R", text: formatR(trade.r!), tone };
  const w = instrumentWords({ unit: (trade.sizeUnit ?? undefined) as Instrument["unit"], stepName: (trade.stepName ?? undefined) as Instrument["stepName"] });
  const figures: Figure[] = [
    { label: "Side", value: trade.direction === "long" ? "Long" : "Short" },
    // The instrument's own words (V1.2 P2-a): contracts and ticks, not always lots and pips.
    ...(trade.lots !== null ? [{ label: capital(w.units), value: mode === "privacy" ? MASK : w.sizeNumber(trade.lots), mono: true }] : []),
    ...(trade.pips !== null ? [{ label: `Gross ${w.steps}`, value: formatPips(trade.pips), mono: true }] : []),
    ...(hasR && mode === "currency" ? [{ label: "R", value: formatR(trade.r!), tone }] : []),
    ...(!hasR || mode !== "currency" ? (trade.net !== null ? [{ label: "Net", value: money(trade.net), tone: hasR ? tone : "" }] : []) : []),
    { label: "Model", value: trade.discretionary ? `${trade.modelName ?? "No model"} · Discretionary` : (trade.modelName ?? "Not set") },
  ];
  return { hero, figures };
}

/** A trade's note: the trade's figures and rating, then your note. */
export function TradeNotePane({
  trade,
  currency,
  timeZone,
  note,
  folderId,
  templates,
  defaultTemplateId,
  actions,
  grade,
}: {
  /** The stored grade from its snapshot (the Strategy tab's card), read only (4E plan decision 3). */
  grade?: ReactNode;
  trade: TradeListRow;
  currency: string;
  timeZone: string | null;
  note: OpenNote | null;
  folderId: string;
  templates: readonly NoteTemplate[];
  defaultTemplateId: string | null;
  actions: NoteActions;
}) {
  const { hero, figures } = useTradeFigures(trade, currency);
  const revRef = useLatestRev(note?.rev ?? 0);
  return (
    <>
      <Header title={tradeTitle(trade, timeZone)} meta={note?.trashedAt ? "Trade note · In the trash" : note ? "Trade note" : "Trade note · Not written yet"}>
        {note && !note.trashedAt ? <NoteMenu note={note} folders={[]} actions={actions} revRef={revRef} /> : null}
      </Header>
      <Strip
        heroLabel={hero.label}
        hero={<p className={cn("type-kpi tabular-nums", hero.tone)}>{hero.text}</p>}
        figures={figures}
        action={
          <Link href={`/trades/${trade.id}` as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
            View trade details <ArrowUpRight aria-hidden strokeWidth={1.5} />
          </Link>
        }
      >
        {trade.tradeType === "live" ? (
          <div className="flex items-center gap-2">
            <span className="type-label text-muted-foreground">Rating</span>
            <RatingCell t={trade} />
          </div>
        ) : null}
      </Strip>
      {grade ? (
        <section aria-label="Grade" className="flex flex-col gap-3">
          {grade}
        </section>
      ) : null}
      <TradeNoteBody tradeId={trade.id} note={note} folderId={folderId} templates={templates} defaultTemplateId={defaultTemplateId} actions={actions} revRef={revRef} />
      {/* The trade's screenshots, the same ones as on its trade page. */}
      <AttachmentGallery owner={{ kind: "trade", id: trade.id }} label="Trade screenshots" className="max-w-[80ch]" />
    </>
  );
}

/** The note itself: shared with the trade page's Notes tab. */
export function TradeNoteBody({
  tradeId,
  note,
  folderId,
  templates,
  defaultTemplateId,
  actions,
  revRef: sharedRev,
}: {
  tradeId: string;
  note: OpenNote | null;
  folderId: string;
  templates: readonly NoteTemplate[];
  defaultTemplateId: string | null;
  actions: NoteActions;
  revRef?: MutableRefObject<number>;
}) {
  const router = useRouter();
  const ownRev = useLatestRev(note?.rev ?? 0);
  const revRef = sharedRev ?? ownRev;
  if (note?.trashedAt) return <Trashed note={note} actions={actions} after={() => router.refresh()} />;
  return (
    <NoteEditor
      // Keyed on the trade, so the first save (which creates the row) doesn't remount the editor.
      key={tradeId}
      // A trade note with no row yet gets its id at its first save (rev 0 creates it).
      id={note?.id ?? null}
      rev={note?.rev ?? 0}
      revRef={revRef}
      folderId={folderId}
      tradeId={tradeId}
      title={note?.title ?? ""}
      body={note?.body ?? null}
      templates={choices(templates.filter((t) => t.kind === "note"))}
      defaultTemplateId={defaultTemplateId}
      save={actions.saveNote}
      withTitle={false}
      label="Trade note"
      placeholder="Execute with conviction. Journal with clarity."
    />
  );
}

/** A day's figures from its trades (the day each one closed, as Trades counts them). */
function DayStrip({ day, trades, isToday, breakevenR }: { day: string; trades: readonly DayTrade[]; isToday: boolean; breakevenR: number }) {
  const live = trades.filter((t) => t.tradeType === "live");
  const { r, withR } = sumR(live);
  const w = live.filter((t) => t.result === "win").length;
  const be = live.filter((t) => t.result === "breakeven").length;
  const l = live.filter((t) => t.result === "loss").length;
  // A day's result is decided on its summed net R (Q46), with the band the selected accounts share, as Trades does.
  const result = dayResult(live.filter((t) => t.rStatus === "ok").map((t) => t.r), breakevenR);
  return (
    <Strip
      heroLabel={r === null ? "Day result" : `Day result · R${withR < live.length ? ` (of ${live.length} with R: ${withR})` : ""}`}
      hero={live.length ? <p className={cn("type-kpi tabular-nums", result ? TONE[result] : "")}>{r === null ? "—" : formatR(r)}</p> : <p className="type-body text-muted-foreground">No trades this day</p>}
      figures={live.length ? [{ label: "Trades", value: String(live.length) }, { label: withR < live.length ? `W / BE / L (of ${withR} with R)` : "W / BE / L", value: `${w} / ${be} / ${l}` }] : []}
      action={
        live.length ? (
          <Link href={`/trades/day#day-${day}` as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
            View in Trades <ArrowUpRight aria-hidden strokeWidth={1.5} />
          </Link>
        ) : isToday ? (
          <Link href={"/today" as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
            Open Today <ArrowUpRight aria-hidden strokeWidth={1.5} />
          </Link>
        ) : undefined
      }
    />
  );
}

/** A Daily Journal note: the day's plan, saved to the day journal (0022) as on Today. */
export function DayPane({
  entry,
  today,
  trades,
  templates,
  defaultTemplateId,
  saveDay,
  noSettings,
  breakevenR,
  timeZone,
}: {
  breakevenR: number;
  entry: JournalDayFull;
  today: string | null;
  trades: readonly DayTrade[];
  templates: readonly NoteTemplate[];
  defaultTemplateId: string | null;
  saveDay: SaveDayAction;
  noSettings: boolean;
  timeZone?: string | null;
}) {
  const router = useRouter();
  const planId = useId();
  const isToday = entry.day === today;
  const closed = entry.closedAt !== null;
  const [plan, setPlan] = useState(entry.plan ?? "");
  const [rev, setRev] = useState(entry.rev);
  const [status, setStatus] = useState<{ kind: "idle" | "pending" | "saving" | "saved" } | { kind: "error"; message: string }>({ kind: "idle" });
  const [picking, setPicking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(plan);
  const busy = useRef(false);
  const stopped = useRef(false);
  const dayTemplates = choices(templates.filter((t) => t.kind === "day"));
  const save = async () => {
    if (busy.current || stopped.current) return;
    busy.current = true;
    const text = latest.current;
    setStatus({ kind: "saving" });
    const res = await saveDay(entry.day, rev, { plan: text.trim() ? text : null, mood: entry.mood, sleep: entry.sleep, confidence: entry.confidence, note: entry.note });
    busy.current = false;
    if (!res.ok) {
      stopped.current = true;
      return setStatus({ kind: "error", message: res.message });
    }
    setRev(res.rev);
    if (latest.current !== text) void save();
    else setStatus({ kind: "saved" });
  };
  const change = (v: string) => {
    setPlan(v);
    latest.current = v;
    setStatus({ kind: "pending" });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 800);
  };
  const firstSaved = entry.planFirstSavedAt
    ? new Date(entry.planFirstSavedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}) })
    : null;
  return (
    <>
      <Header title={dayLabel(entry.day)} meta={`Daily Journal · ${closed ? "Day closed" : isToday ? "Today" : "Open"}${firstSaved && isToday ? ` · plan first saved ${firstSaved}` : ""}`} />
      <DayStrip day={entry.day} trades={trades} isToday={isToday} breakevenR={breakevenR} />
      <section aria-labelledby={planId} className="flex max-w-[80ch] flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={planId} className="type-card-title">
            Plan
          </h3>
          {closed ? (
            <Link href={`/notebook/recap/${entry.day}` as Route} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Open the session recap
            </Link>
          ) : null}
          {!closed && !noSettings ? (
            <Button size="sm" variant={plan.trim() ? "secondary" : "default"} onClick={() => setPicking(true)}>
              {plan.trim() ? "Template" : "Use a template"}
            </Button>
          ) : null}
        </div>
        {noSettings ? (
          <p className="type-body text-muted-foreground">Set your time zone first (Settings → Sessions & windows): the journal&apos;s days are dates in your zone.</p>
        ) : closed ? (
          <>
            <p className="type-label text-muted-foreground">{isToday ? "This day is closed. Reopen it on Today to change it." : "This day is closed; it keeps its plan as it was."}</p>
            <div className="rounded-md bg-raised p-4">{plan.trim() ? <TemplateText body={plan} /> : <p className="type-body text-muted-foreground">No plan was written.</p>}</div>
          </>
        ) : (
          <>
            {!isToday ? <p className="type-label text-muted-foreground">A plan written after its day is kept, but only a plan saved on the day counts for Journal by.</p> : null}
            <Textarea aria-label="Plan" value={plan} onChange={(e) => change(e.target.value)} onBlur={() => timer.current && (clearTimeout(timer.current), void save())} rows={18} maxLength={20_000} className="font-sans [field-sizing:content]" />
            <p role="status" aria-live="polite" className={cn("type-label", status.kind === "error" ? "text-warn" : "text-muted-foreground")}>
              {status.kind === "pending" ? "Unsaved changes" : status.kind === "saving" ? "Saving…" : status.kind === "saved" ? "Saved" : status.kind === "error" ? status.message : ""}
              {status.kind === "error" ? (
                <>
                  {" "}
                  <button type="button" onClick={() => router.refresh()} className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    Reload
                  </button>
                </>
              ) : null}
            </p>
          </>
        )}
      </section>
      {noSettings ? null : <AttachmentGallery owner={{ kind: "day", id: entry.day }} className="max-w-[80ch]" />}
      <TemplateDialog open={picking} onOpenChange={setPicking} templates={dayTemplates} defaultId={defaultTemplateId} replaces={!!plan.trim()} onUse={(t) => change(t.body)} />
    </>
  );
}

function Recorded({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="type-body flex items-baseline justify-between gap-4 border-b border-border py-2">
      <span>{label}</span>
      <span className={cn(value === null && "text-muted-foreground")}>{value ?? "Not recorded"}</span>
    </div>
  );
}

/** A Sessions Recap note: the day's Close review (0022), read only here. */
export function RecapPane({ entry, today, trades, breakevenR }: { entry: JournalDayFull; today: string | null; trades: readonly DayTrade[]; breakevenR: number }) {
  const reviewId = useId();
  const isToday = entry.day === today;
  return (
    <>
      <Header title={dayLabel(entry.day)} meta="Sessions Recap · Day closed" />
      <DayStrip day={entry.day} trades={trades} isToday={isToday} breakevenR={breakevenR} />
      <section aria-labelledby={reviewId} className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id={reviewId} className="type-card-title">
            Session review
          </h3>
          <Link href={`/notebook/day/${entry.day}` as Route} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Open the day journal
          </Link>
        </div>
        <p className="type-label text-muted-foreground">Written on Today when the day is closed{isToday ? "; reopen it there to change it" : ""}.</p>
        <div className="rounded-md bg-raised p-4">{entry.note?.trim() ? <TemplateText body={entry.note} /> : <p className="type-body text-muted-foreground">No review was written.</p>}</div>
        {entry.tomorrow?.trim() ? (
          <div className="flex flex-col gap-1 rounded-md border border-border px-4 py-3">
            <span className="type-label text-muted-foreground">One thing for tomorrow</span>
            <p className="type-body">{entry.tomorrow}</p>
          </div>
        ) : null}
        <div className="flex flex-col">
          <Recorded label="Mood (1–10)" value={entry.mood === null ? null : String(entry.mood)} />
          <Recorded label="Sleep (1–10)" value={entry.sleep === null ? null : String(entry.sleep)} />
          <Recorded label="Confidence (1–10)" value={entry.confidence === null ? null : String(entry.confidence)} />
        </div>
      </section>
    </>
  );
}

/** A folder with no note open. */
export function NoNoteOpen({ empty, folderName }: { empty: boolean; folderName: string }) {
  return (
    <>
      <h2 id="note-title" className="sr-only">
        {folderName}
      </h2>
      <EmptyState title={empty ? `No notes in ${folderName}` : "Pick a note"} description={empty ? "Notes you write here show in this list." : "Choose a note from the list to read or edit it."} />
    </>
  );
}

export const docOf = (body: unknown): NoteDoc => body as NoteDoc;
export const bodyFromTemplate = (text: string) => templateToDoc(text);
