"use client";

import { dayResult, instrumentWords, noteText, templateToDoc, type Instrument, type NoteDoc } from "@chartemis/core";
import { ArrowUpRight, Ellipsis, FolderInput, RotateCcw, Star, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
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
import { TradeSummary, type TradeGradeState } from "./trade-summary";
import { dayKey, noteKeyOf, tradeNoteKey } from "./save-coordinator";
import { ConflictPanel, SaveStatusLine } from "./save-status";
import type { FindTradeNoteAction, NoteDraft, SaveNoteAction } from "./use-note-save";
import { useDocActions, useDocView, useSavedDoc } from "./use-saved-doc";

/** Optional document-level destination overrides for fixture-only isolation (S3A / F7). */
export interface NotePaneLinks {
  readonly tradeDetails?: (tradeId: string) => string;
  readonly tradesDay?: (day: string) => string;
  readonly today?: string;
  readonly dayJournal?: (day: string) => string;
  readonly dayRecap?: (day: string) => string;
  readonly afterDelete?: () => void;
  /** Map a signed-in Notebook link (the didn't-save notice's "Open") into the lab. */
  readonly resolve?: (liveHref: string) => string;
}

const linkOf = (links: NotePaneLinks | undefined, href: string) => (links?.resolve ? links.resolve(href) : href);

export interface NoteActions {
  readonly saveNote: SaveNoteAction;
  readonly setFavorite: (id: string, favorite: boolean, rev: number) => Promise<NotebookResult>;
  readonly setTrashed: (id: string, trashed: boolean, rev: number, tradeId: string | null) => Promise<NotebookResult>;
  readonly deleteNote: (id: string, rev: number, tradeId: string | null) => Promise<NotebookResult>;
  /** What the server holds for a trade's note: checked before a refused or unanswered first save is sent again. */
  readonly findTradeNote?: FindTradeNoteAction;
}

export type SaveDayAction = (
  day: string,
  rev: number,
  input: { plan: string | null; mood: number | null; sleep: number | null; confidence: number | null; note: string | null },
) => Promise<{ ok: true; rev: number } | { ok: false; message: string; conflict?: boolean }>;

const TONE = { win: "text-laurel", loss: "text-terracotta", breakeven: "text-muted-foreground" } as const;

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
      {children ? <div className="flex items-center gap-1.5 max-sm:gap-3 sm:pointer-coarse:gap-4">{children}</div> : null}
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
function Trashed({ note, actions, after, premium = false }: { note: OpenNote; actions: NoteActions; after: () => void; premium?: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Restore and Delete wait behind anything still saving for this note, on the rev it returned.
  const key = noteKeyOf(note);
  const doc = useDocActions(key, { id: note.id, rev: note.rev, trashed: true });
  const pending = doc.view?.local as NoteDraft | null;
  const conflict = doc.view?.phase === "conflict" && pending;

  const run = (work: (rev: number) => Promise<NotebookResult>, done: () => void) =>
    start(async () => {
      const res = await doc.mutate((ack) => work(ack.rev));
      if (!res.ok) {
        if (res.conflict) {
          setConfirm(false);
          router.refresh();
        }
        return setError(res.message);
      }
      setConfirm(false);
      done();
      router.refresh();
    });
  if (doc.view && conflict) {
    return (
      <ConflictPanel
        view={doc.view}
        copyText={() => [conflict.title.trim(), noteText(conflict.body)].filter(Boolean).join("\n\n")}
        onUseSaved={doc.view.existing?.id === note.id && doc.view.existing.rev <= note.rev ? () => {
          if (!doc.discard({ title: note.title, body: note.body, folderId: note.folderId })) router.refresh();
        } : null}
        onLoadSaved={null}
        onRestore={doc.view.existing?.trashed ? async () => {
          await doc.restore((row) => actions.setTrashed(row.id, false, row.rev, note.tradeId));
          router.refresh();
        } : null}
        saved={
          <>
            <p className="type-body">Your unsaved text</p>
            <p className="whitespace-pre-wrap wrap-anywhere">{conflict.title} {noteText(conflict.body)}</p>
            <p className="type-body">Saved version in the trash</p>
            <RichEditor initial={note.body} readOnly premium={premium} label="Saved version in the trash" />
          </>
        }
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className={cn("flex flex-wrap items-center gap-2 rounded-md bg-raised px-4 py-3", premium && "rounded-[12px] border border-hairline")}>
        <p className="type-body flex-1">This note is in the trash.</p>
        <Button size="sm" variant="outline" className={cn("bg-surface", premium && "max-sm:min-h-11 pointer-coarse:min-h-11")} disabled={busy} onClick={() => run((rev) => actions.setTrashed(note.id, false, rev, note.tradeId), () => {})}>
          <RotateCcw aria-hidden strokeWidth={1.5} /> Restore
        </Button>
        <Button size="sm" variant="outline" className={cn(premium && "max-sm:min-h-11 pointer-coarse:min-h-11")} disabled={busy} onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden strokeWidth={1.5} /> Delete for good
        </Button>
      </div>
      {error ? (
        <p role="alert" className="type-label text-warn">
          {error}
        </p>
      ) : null}
      <RichEditor initial={note.body} readOnly premium={premium} label="Note (in the trash, read only)" />
      <ConfirmDelete open={confirm} onOpenChange={setConfirm} busy={busy} onConfirm={() => run((rev) => actions.deleteNote(note.id, rev, note.tradeId), () => (doc.forget(), after()))} />
    </div>
  );
}

function NoteMenu({
  note,
  folders,
  actions,
  onMove,
  folderId = note.folderId,
}: {
  note: OpenNote;
  folders: readonly NoteFolder[];
  actions: NoteActions;
  onMove?: (folderId: string) => void;
  /** The folder it is in now (a move updates it before the list refreshes). */
  folderId?: string;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [favorite, setFavorite] = useState(note.favorite);
  const targets = folders.filter((f) => (f.kind === "free" || f.kind === "custom") && f.id !== folderId);
  // Favorite and Trash wait behind the note's own saves and use the rev the last one returned.
  const doc = useDocActions(noteKeyOf(note), { id: note.id, rev: note.rev });
  const run = (work: (rev: number) => Promise<NotebookResult>, opts: { dropsDraft?: boolean } = {}, onError?: () => void) =>
    start(async () => {
      const res = await doc.mutate((ack) => work(ack.rev), opts);
      if (!res.ok) {
        onError?.();
        if (res.conflict) router.refresh();
        return setError(res.message);
      }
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
          run((rev) => actions.setFavorite(note.id, !prev, rev), {}, () => setFavorite(prev));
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
          <DropdownMenuItem onClick={() => run((rev) => actions.setTrashed(note.id, true, rev, note.tradeId), { dropsDraft: true })}>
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
  premium = false,
  links,
}: {
  note: OpenNote;
  folders: readonly NoteFolder[];
  templates: readonly NoteTemplate[];
  actions: NoteActions;
  /** The session's page, for a session note (the lab passes its own). */
  sessionHref?: string | null;
  /** S3A default-off premium document layout. */
  premium?: boolean;
  links?: NotePaneLinks;
}) {
  const router = useRouter();
  const doc = useDocView(noteKeyOf(note));
  // A move not yet saved (you left the note mid-save) keeps its folder when you come back.
  const draft = (doc?.local ?? (doc && doc.ack.rev > note.rev ? doc.saved : null)) as NoteDraft | null;
  const [folderId, setFolderId] = useState(() => draft?.folderId ?? note.folderId);
  const folder = folders.find((f) => f.id === folderId);
  if (note.trashedAt) {
    return (
      <>
        <Header title={note.title.trim() || "Untitled"} meta={`${folder?.name ?? "Note"} · In the trash`} />
        <Trashed
          note={note}
          actions={actions}
          premium={premium}
          after={() => (links?.afterDelete ? links.afterDelete() : router.push("/notebook/folder/trash" as Route))}
        />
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
              <Link href={sessionHref as Route} className={cn(buttonVariants({ variant: "outline", size: "sm" }), premium && "max-sm:min-h-11 pointer-coarse:min-h-11")}>
                Open the session
              </Link>
            ) : null}
            <NoteMenu note={note} folders={folders} actions={actions} folderId={folderId} onMove={note.sessionId ? undefined : setFolderId} />
          </>
        }
        key={note.id}
        id={note.id}
        rev={note.rev}
        folderId={folderId}
        tradeId={null}
        href={linkOf(links, `/notebook/note/${note.id}`)}
        docLabel={note.title.trim() ? `“${note.title.trim()}”` : "your untitled note"}
        sessionId={note.sessionId}
        title={note.title}
        body={note.body}
        templates={choices(templates.filter((t) => t.kind === "note"))}
        defaultTemplateId={folder?.defaultTemplateId ?? null}
        save={actions.saveNote}
        withTitle
        premium={premium}
        label="Note"
      />
      <AttachmentGallery owner={{ kind: "note", id: note.id }} className={premium ? "w-full" : "max-w-[80ch]"} />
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
  premium = false,
  gradeState,
  links,
  initialSummaryExpanded = false,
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
  /** S3A default-off premium document & unified trade summary. */
  premium?: boolean;
  /** S3A explicit grade-availability state (F1). */
  gradeState?: TradeGradeState;
  /** Optional fixture-safe link overrides (F7). */
  links?: NotePaneLinks;
  initialSummaryExpanded?: boolean;
}) {
  const { hero, figures } = useTradeFigures(trade, currency);
  // A note created in this tab (its first save) gets its menu as soon as the save succeeds.
  const doc = useDocView(tradeNoteKey(trade.id));
  const created = !note && doc?.persisted && doc.ack.id ? doc.ack.id : null;
  const menuNote: OpenNote | null =
    note ?? (created ? { id: created, folderId, tradeId: trade.id, sessionId: null, title: "", body: { type: "doc", content: [{ type: "paragraph" }] }, favorite: false, trashedAt: null, rev: doc!.ack.rev } : null);
  const tradeHref = links?.tradeDetails ? links.tradeDetails(trade.id) : `/trades/${trade.id}`;
  return (
    <>
      <Header title={tradeTitle(trade, timeZone)} meta={note?.trashedAt ? "Trade note · In the trash" : menuNote ? "Trade note" : "Trade note · Not written yet"}>
        {menuNote && !menuNote.trashedAt ? <NoteMenu key={menuNote.id} note={menuNote} folders={[]} actions={actions} /> : null}
      </Header>
      {premium ? (
        <TradeSummary
          trade={trade}
          currency={currency}
          tradeHref={tradeHref}
          gradeState={gradeState ?? (trade.tradeType === "missed" ? { kind: "missed" } : { kind: "unavailable" })}
          initialExpanded={initialSummaryExpanded}
        />
      ) : (
        <>
          <Strip
            heroLabel={hero.label}
            hero={<p className={cn("type-kpi tabular-nums", hero.tone)}>{hero.text}</p>}
            figures={figures}
            action={
              <Link href={tradeHref as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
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
        </>
      )}
      <TradeNoteBody
        tradeId={trade.id}
        note={note}
        folderId={folderId}
        templates={templates}
        defaultTemplateId={defaultTemplateId}
        actions={actions}
        premium={premium}
        afterDelete={links?.afterDelete}
        href={linkOf(links, `/notebook/trade/${trade.id}`)}
        docLabel={`the note for ${tradeTitle(trade, timeZone)}`}
      />
      {/* The trade's screenshots, the same ones as on its trade page. */}
      <AttachmentGallery owner={{ kind: "trade", id: trade.id }} label="Trade screenshots" className={premium ? "w-full" : "max-w-[80ch]"} />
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
  premium = false,
  afterDelete,
  href,
  docLabel = "the trade note",
}: {
  tradeId: string;
  note: OpenNote | null;
  folderId: string;
  templates: readonly NoteTemplate[];
  defaultTemplateId: string | null;
  actions: NoteActions;
  /** S3A default-off premium editor (never passed by Trade detail Notes tab). */
  premium?: boolean;
  afterDelete?: () => void;
  /** Where this note opens again (the notice when it didn't save after you left). */
  href?: string;
  docLabel?: string;
}) {
  const router = useRouter();
  if (note?.trashedAt) return <Trashed note={note} actions={actions} premium={premium} after={() => (afterDelete ? afterDelete() : router.refresh())} />;
  return (
    <NoteEditor
      // Keyed on the trade, so the first save (which creates the row) doesn't remount the editor.
      key={tradeId}
      // A trade note with no row yet gets its id at its first save (rev 0 creates it).
      id={note?.id ?? null}
      rev={note?.rev ?? 0}
      folderId={folderId}
      tradeId={tradeId}
      findTradeNote={actions.findTradeNote}
      restoreNote={(id, rev) => actions.setTrashed(id, false, rev, tradeId)}
      href={href ?? `/trades/${tradeId}?tab=notes`}
      docLabel={docLabel}
      title={note?.title ?? ""}
      body={note?.body ?? null}
      templates={choices(templates.filter((t) => t.kind === "note"))}
      defaultTemplateId={defaultTemplateId}
      save={actions.saveNote}
      withTitle={false}
      premium={premium}
      label="Trade note"
      placeholder="Execute with conviction. Journal with clarity."
    />
  );
}

/** A day's figures from its trades (the day each one closed, as Trades counts them). */
function DayStrip({
  day,
  trades,
  isToday,
  breakevenR,
  premium = false,
  links,
}: {
  day: string;
  trades: readonly DayTrade[];
  isToday: boolean;
  breakevenR: number;
  premium?: boolean;
  links?: NotePaneLinks;
}) {
  const live = trades.filter((t) => t.tradeType === "live");
  const { r, withR } = sumR(live);
  const w = live.filter((t) => t.result === "win").length;
  const be = live.filter((t) => t.result === "breakeven").length;
  const l = live.filter((t) => t.result === "loss").length;
  // A day's result is decided on its summed net R (Q46), with the band the selected accounts share, as Trades does.
  const result = dayResult(live.filter((t) => t.rStatus === "ok").map((t) => t.r), breakevenR);
  const tradesHref = links?.tradesDay ? links.tradesDay(day) : `/trades/day?month=${day.slice(0, 7)}#day-${day}`;
  const todayHref = links?.today ?? "/today";

  if (premium) {
    return (
      <section aria-label="Day summary" data-slot="premium-day-summary" className="rounded-[12px] border border-hairline bg-raised px-4 py-3">
        <div className="flex min-h-[56px] flex-wrap items-center justify-between gap-x-5 gap-y-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="type-label text-muted-foreground">
              {r === null ? "Day result" : `Day result · R${withR < live.length ? ` (of ${live.length} with R: ${withR})` : ""}`}
            </span>
            {live.length ? (
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <span className={cn("type-figure tabular-nums", result ? TONE[result] : "")}>{r === null ? "—" : formatR(r)}</span>
                <span className="type-label tabular-nums text-muted-foreground">
                  {live.length} {live.length === 1 ? "trade" : "trades"} · {w}W / {be}BE / {l}L
                </span>
              </div>
            ) : (
              <p className="type-body text-muted-foreground">No trades this day</p>
            )}
          </div>
          {live.length ? (
            <Link
              href={tradesHref as Route}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-9 bg-surface max-sm:min-h-11 pointer-coarse:min-h-11")}
            >
              View in Trades <ArrowUpRight aria-hidden strokeWidth={1.5} />
            </Link>
          ) : isToday ? (
            <Link
              href={todayHref as Route}
              className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-9 bg-surface max-sm:min-h-11 pointer-coarse:min-h-11")}
            >
              Open Today <ArrowUpRight aria-hidden strokeWidth={1.5} />
            </Link>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <Strip
      heroLabel={r === null ? "Day result" : `Day result · R${withR < live.length ? ` (of ${live.length} with R: ${withR})` : ""}`}
      hero={live.length ? <p className={cn("type-kpi tabular-nums", result ? TONE[result] : "")}>{r === null ? "—" : formatR(r)}</p> : <p className="type-body text-muted-foreground">No trades this day</p>}
      figures={live.length ? [{ label: "Trades", value: String(live.length) }, { label: withR < live.length ? `W / BE / L (of ${withR} with R)` : "W / BE / L", value: `${w} / ${be} / ${l}` }] : []}
      action={
        live.length ? (
          <Link href={tradesHref as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
            View in Trades <ArrowUpRight aria-hidden strokeWidth={1.5} />
          </Link>
        ) : isToday ? (
          <Link href={todayHref as Route} className={cn(buttonVariants({ variant: "outline" }), "bg-surface")}>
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
  premium = false,
  links,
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
  premium?: boolean;
  links?: NotePaneLinks;
}) {
  const router = useRouter();
  const planId = useId();
  const isToday = entry.day === today;
  const closed = entry.closedAt !== null;
  // The day's plan saves through the tab's coordinator, keyed by its date: one save at a time, each on
  // the rev the last one returned, and text not yet saved is still here when you come back to the day.
  type DayDraft = Parameters<SaveDayAction>[2];
  const snapshot: DayDraft = { plan: entry.plan, mood: entry.mood, sleep: entry.sleep, confidence: entry.confidence, note: entry.note };
  const { view, edit, flush, retry, discard } = useSavedDoc<DayDraft>(
    dayKey(entry.day),
    { id: entry.day, rev: entry.rev },
    {
      snapshot,
      send: (ack, day) => saveDay(entry.day, ack.rev, day),
      href: links?.dayJournal ? links.dayJournal(entry.day) : linkOf(links, `/notebook/day/${entry.day}`),
      label: `the plan for ${dayLabel(entry.day)}`,
    },
  );
  const current = view.local ?? (view.ack.rev > entry.rev ? view.saved : null) ?? snapshot;
  const [plan, setPlan] = useState(() => current.plan ?? "");
  const [picking, setPicking] = useState(false);
  const loadedPlan = entry.plan ?? "";
  const [seenRemote, setSeenRemote] = useState(view.remote);
  if (view.remote !== seenRemote) {
    // A newer plan adopted from the server (nothing local outstanding): show it.
    setSeenRemote(view.remote);
    setPlan(current.plan ?? "");
  }
  const dayTemplates = choices(templates.filter((t) => t.kind === "day"));
  const change = (v: string) => {
    setPlan(v);
    edit({ ...current, plan: v.trim() ? v : null });
  };
  const firstSaved = entry.planFirstSavedAt
    ? new Date(entry.planFirstSavedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...(timeZone ? { timeZone } : {}) })
    : null;
  const recapHref = links?.dayRecap ? links.dayRecap(entry.day) : `/notebook/recap/${entry.day}`;
  return (
    <>
      <Header title={dayLabel(entry.day)} meta={`Daily Journal · ${closed ? "Day closed" : isToday ? "Today" : "Open"}${firstSaved && isToday ? ` · plan first saved ${firstSaved}` : ""}`} />
      <DayStrip day={entry.day} trades={trades} isToday={isToday} breakevenR={breakevenR} premium={premium} links={links} />
      <section aria-labelledby={planId} className={cn("flex flex-col gap-2", premium ? "max-w-[74ch]" : "max-w-[80ch]")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={planId} className="type-card-title">
            Plan
          </h3>
          {closed ? (
            <Link href={recapHref as Route} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Open the session recap
            </Link>
          ) : null}
          {!closed && !noSettings ? (
            <Button size="sm" variant={plan.trim() ? "secondary" : "default"} className={cn(premium && "max-sm:min-h-11 pointer-coarse:min-h-11")} onClick={() => setPicking(true)}>
              {plan.trim() ? "Template" : "Use a template"}
            </Button>
          ) : null}
        </div>
        {noSettings ? (
          <p className="type-body text-muted-foreground">Set your time zone first (Settings → Sessions & windows): the journal&apos;s days are dates in your zone.</p>
        ) : closed ? (
          <>
            <p className="type-label text-muted-foreground">{isToday ? "This day is closed. Reopen it on Today to change it." : "This day is closed; it keeps its plan as it was."}</p>
            <div className={cn("rounded-md bg-raised p-4", premium && "rounded-[12px] border border-hairline text-base leading-[26px]")}>{plan.trim() ? <TemplateText body={plan} /> : <p className="type-body text-muted-foreground">No plan was written.</p>}</div>
          </>
        ) : (
          <>
            {!isToday ? <p className="type-label text-muted-foreground">A plan written after its day is kept, but only a plan saved on the day counts for Journal by.</p> : null}
            <Textarea
              aria-label="Plan"
              value={plan}
              onChange={(e) => change(e.target.value)}
              onBlur={flush}
              rows={18}
              maxLength={20_000}
              className={cn("font-sans [field-sizing:content]", premium && "text-base leading-[26px]")}
            />
            <SaveStatusLine view={view} onRetry={retry} />
            <ConflictPanel
              view={view}
              noun="plan"
              copyText={() => plan}
              onUseSaved={view.serverRev !== null && entry.rev >= view.serverRev ? () => {
                if (discard()) setPlan(loadedPlan);
                else router.refresh();
              } : null}
              onLoadSaved={view.serverRev === null || entry.rev < view.serverRev ? () => router.refresh() : null}
              onRestore={null}
              saved={
                view.serverRev !== null && entry.rev >= view.serverRev ? (
                  <details className="rounded-md border border-hairline bg-surface px-3 py-2">
                    <summary className="type-label cursor-pointer rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">The saved plan</summary>
                    <div className="pt-2">{loadedPlan.trim() ? <TemplateText body={loadedPlan} /> : <p className="type-body text-muted-foreground">No plan.</p>}</div>
                  </details>
                ) : null
              }
            />
          </>
        )}
      </section>
      {noSettings ? null : <AttachmentGallery owner={{ kind: "day", id: entry.day }} className={premium ? "w-full" : "max-w-[80ch]"} />}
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
export function RecapPane({
  entry,
  today,
  trades,
  breakevenR,
  premium = false,
  links,
}: {
  entry: JournalDayFull;
  today: string | null;
  trades: readonly DayTrade[];
  breakevenR: number;
  premium?: boolean;
  links?: NotePaneLinks;
}) {
  const reviewId = useId();
  const isToday = entry.day === today;
  const dayHref = links?.dayJournal ? links.dayJournal(entry.day) : `/notebook/day/${entry.day}`;
  return (
    <>
      <Header title={dayLabel(entry.day)} meta="Sessions Recap · Day closed" />
      <DayStrip day={entry.day} trades={trades} isToday={isToday} breakevenR={breakevenR} premium={premium} links={links} />
      <section aria-labelledby={reviewId} className={cn("flex flex-col gap-2", premium && "max-w-[74ch]")}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id={reviewId} className="type-card-title">
            Session review
          </h3>
          <Link href={dayHref as Route} className="type-label rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Open the day journal
          </Link>
        </div>
        <p className="type-label text-muted-foreground">Written on Today when the day is closed{isToday ? "; reopen it there to change it" : ""}.</p>
        <div className={cn("rounded-md bg-raised p-4", premium && "rounded-[12px] border border-hairline text-base leading-[26px]")}>{entry.note?.trim() ? <TemplateText body={entry.note} /> : <p className="type-body text-muted-foreground">No review was written.</p>}</div>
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
