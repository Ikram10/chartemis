"use client";

import { bookmarkAt, bookmarkToForm, moveBookmark, resumeRow, type BacktestBookmark, type ResumeRow } from "@chartemis/core";
import { Bookmark, ExternalLink } from "lucide-react";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { BookmarkEditor, zoneName, type BookmarkSaveResult } from "./bookmark-form";

export interface BookmarkInstrument {
  readonly symbol: string;
  readonly label: string;
}

/** A saved trade's close, offered as the bookmark's new place (R3: one click, never automatic). */
export interface BookmarkMoveOffer {
  /** Wall time "YYYY-MM-DDTHH:MM" in the row's zone. */
  readonly at: string;
  readonly symbol: string;
}

const noSubscribe = () => () => {};
const DAY_MS = 86_400_000;

/** "Tue 10 Mar 2026" from a wall date. */
export function wallDateLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" }).replace(/,/g, "");
}

/** "Saved just now", "Saved today", "Saved yesterday", "Saved 3 days ago". */
export function savedAgo(savedAt: string, now: number): string {
  const ms = now - new Date(savedAt).getTime();
  if (!Number.isFinite(ms) || ms < 60_000) return "Saved just now";
  const days = Math.floor(ms / DAY_MS);
  if (days < 1) return "Saved today";
  if (days === 1) return "Saved yesterday";
  return `Saved ${days} days ago`;
}

/**
 * The session's replay bookmark (N06, #181; R1–R5 A): one quiet strip above the entry row. Resume
 * fills the row's date, open time and pair and focuses Entry; it never saves (`onResume`). Edit opens
 * the form in place; Save is explicit. After each saved trade it offers to move the bookmark to that
 * trade's close. An archived session shows the bookmark as text, with no Resume or Edit.
 */
export function BookmarkStrip({
  bookmark,
  savedAt,
  archived,
  rowZone,
  instruments,
  onResume,
  onSave,
  moveOffer = null,
  onDismissMove,
}: {
  bookmark: BacktestBookmark | null;
  /** When it was last saved (ISO); shown as "Saved N days ago" once the page is in the browser. */
  savedAt: string | null;
  archived: boolean;
  /** The zone the entry row reads times in: the session's chart zone, or yours. */
  rowZone: string;
  instruments: readonly BookmarkInstrument[];
  onResume: (row: ResumeRow) => void;
  onSave: (b: BacktestBookmark) => Promise<BookmarkSaveResult>;
  moveOffer?: BookmarkMoveOffer | null;
  onDismissMove?: () => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  // One status line, visible and announced; a failure reads as a warning.
  const [status, setStatusState] = useState<{ readonly text: string; readonly warn: boolean } | null>(null);
  const setStatus = (text: string | null, warn = false) => setStatusState(text ? { text, warn } : null);
  // A new move offer replaces what the strip said before (it said "Nothing was saved" about the row).
  const [offerSeen, setOfferSeen] = useState<BookmarkMoveOffer | null>(null);
  if (moveOffer !== offerSeen) {
    setOfferSeen(moveOffer);
    if (moveOffer) setStatusState(null);
  }
  const [showSkipped, setShowSkipped] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  // Relative time only in the browser, so the server and the first render agree.
  const now = useSyncExternalStore(noSubscribe, () => Math.floor(Date.now() / 60_000) * 60_000, () => null);
  const label = (s: string) => instruments.find((i) => i.symbol === s)?.label ?? s;
  const symbols = instruments.map((i) => i.symbol);

  if (archived && !bookmark) return null;

  const close = (msg: string | null) => {
    setEditing(false);
    setStatus(msg);
    requestAnimationFrame(() => editButton.current?.focus());
  };
  const save = async (b: BacktestBookmark) => {
    const res = await onSave(b);
    if (res.ok) close(`Bookmark saved: ${wallDateLabel(b.at.slice(0, 10))} · ${b.at.slice(11, 16)} ${zoneName(b.zone)}.`);
    return res;
  };
  const resume = () => {
    if (!bookmark) return;
    const row = resumeRow(bookmark, rowZone, symbols);
    if (!row) {
      setStatus("This bookmark's time can't be read in the chart's zone. Edit it to fix the time.", true);
      return;
    }
    onDismissMove?.();
    onResume(row);
    setStatus(
      row.missingSymbol
        ? `Row set to ${wallDateLabel(row.date)} · ${row.open}. ${label(row.missingSymbol)} isn't one of this session's instruments now, so the row keeps its pair: pick one. Nothing was saved.`
        : `Row set to ${wallDateLabel(row.date)} · ${row.open} · ${label(row.symbol!)}. Nothing was saved.`,
    );
  };
  const move = async () => {
    if (!moveOffer) return;
    const next = bookmark ? moveBookmark(bookmark, moveOffer.at, rowZone, moveOffer.symbol) : bookmarkAt(moveOffer.at, rowZone, moveOffer.symbol);
    const res = await onSave(next);
    setStatus(res.ok ? `Bookmark moved to ${moveOffer.at.slice(11, 16)}.` : `The bookmark didn't move: ${res.message}`, !res.ok);
    if (res.ok) onDismissMove?.();
  };

  const open = bookmark?.openTrade;
  const details = bookmark
    ? [
        bookmark.next ? `Next: ${bookmark.next}` : null,
        open ? `Open trade: ${open.direction} ${open.entry}, ${open.plan}` : null,
      ].filter((x): x is string => x !== null)
    : [];

  return (
    <section aria-labelledby={`${id}-title`} data-bookmark className="card-surface flex flex-col gap-2 px-5 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id={`${id}-title`} className="type-label flex items-center gap-1.5 font-medium text-foreground">
          <Bookmark aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" />
          Bookmark
        </h2>
        {bookmark ? (
          <p className="type-label tabular-nums text-foreground" data-bookmark-at>
            {`${wallDateLabel(bookmark.at.slice(0, 10))} · ${bookmark.at.slice(11, 16)} ${zoneName(bookmark.zone)} · ${label(bookmark.symbol)}${bookmark.timeframe ? ` · ${bookmark.timeframe}` : ""}`}
          </p>
        ) : (
          <p className="type-label text-muted-foreground">No bookmark yet · Add one when you stop</p>
        )}
        {bookmark?.chartUrl ? (
          <a href={bookmark.chartUrl} target="_blank" rel="noopener noreferrer" className="type-label inline-flex items-center gap-1 font-medium text-foreground underline underline-offset-2">
            Open chart
            <ExternalLink aria-hidden strokeWidth={1.5} className="size-3.5" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        ) : null}
        {archived ? null : (
          <div className="flex items-center gap-1">
            {bookmark ? (
              <Button type="button" variant="outline" size="sm" onClick={resume} disabled={editing}>
                Resume
              </Button>
            ) : null}
            <Button
              ref={editButton}
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={editing}
              onClick={() => {
                setStatus(null);
                onDismissMove?.();
                setEditing((e) => !e);
              }}
            >
              {bookmark ? "Edit" : "Add bookmark"}
            </Button>
          </div>
        )}
        {bookmark && savedAt && now !== null ? <span className="type-label ml-auto text-muted-foreground">{savedAgo(savedAt, now)}</span> : null}
      </div>
      {details.length || bookmark?.skipped.length ? (
        <div className="type-label flex flex-wrap items-baseline gap-x-3 gap-y-1 text-muted-foreground">
          {details.map((d) => (
            <span key={d} className="min-w-0 break-words">
              {d}
            </span>
          ))}
          {bookmark?.skipped.length ? (
            <button type="button" aria-expanded={showSkipped} aria-controls={`${id}-skipped`} className="font-medium text-foreground underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setShowSkipped((s) => !s)}>
              {`Skipped ${bookmark.skipped.length}`}
            </button>
          ) : null}
        </div>
      ) : null}
      {bookmark?.skipped.length && showSkipped ? (
        <ul id={`${id}-skipped`} className="type-label flex flex-col gap-0.5 text-muted-foreground">
          {bookmark.skipped.map((s, n) => (
            <li key={n}>
              <span className="tabular-nums text-foreground">{s.at.slice(11, 16)}</span> {s.note}
            </li>
          ))}
        </ul>
      ) : null}
      <div role="status" className="contents">
      {moveOffer && !archived && !editing ? (
        <div className="type-label flex flex-wrap items-center gap-2 text-muted-foreground">
          <span>{`Trade saved, closed ${moveOffer.at.slice(11, 16)}.`}</span>
          <Button type="button" variant="outline" size="sm" onClick={() => void move()}>
            {bookmark ? `Move bookmark to ${moveOffer.at.slice(11, 16)}` : `Bookmark ${moveOffer.at.slice(11, 16)}`}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onDismissMove}>
            Not now
          </Button>
        </div>
      ) : null}
      </div>
      {editing ? (
        <BookmarkEditor
          initial={
            bookmark
              ? bookmarkToForm(bookmark)
              : { date: "", time: "", zone: rowZone, symbol: instruments.length === 1 ? instruments[0]!.symbol : "", timeframe: "", chartUrl: "", skipped: [], next: "", openTrade: null }
          }
          instruments={instruments}
          onSave={save}
          onCancel={() => close(null)}
        />
      ) : null}
      <p role="status" data-bookmark-status className={status?.warn ? "type-label text-warn" : "type-label text-muted-foreground"}>
        {editing ? null : status?.text}
      </p>
    </section>
  );
}
