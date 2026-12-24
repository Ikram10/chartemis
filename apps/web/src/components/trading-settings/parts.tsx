"use client";

import { AlertTriangle, LayoutTemplate, RotateCcw, TriangleAlert, Undo2 } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { PAGE_LABELS, pageOf, useIssues, useSettings, useSettingsBackend, type SaveStatus, type SettingsScope } from "./store";

const STATUS_TEXT: Readonly<Record<SaveStatus, string>> = {
  saved: "All changes saved",
  saving: "Saving…",
  invalid: "Not saved: fix the problem marked below.",
  failed: "Couldn't save your last change.",
  conflict: "Your settings were changed in another tab.",
};

/**
 * The page's save line, sticky under the header: status, Retry or Show the latest, Start from a
 * template, and Undo (also Ctrl+Z outside a field). Risk, Sessions and News save together, so a
 * problem on another of those pages is named here, with a link to it.
 */
export function SaveBar({
  scope,
  templateNote,
  presentation = "legacy",
  hideTemplate = false,
}: {
  scope: SettingsScope;
  templateNote?: string;
  /** "premium": the S4 preview's wording (Saving… / Saved / Save failed). The default keeps STATUS_TEXT. */
  presentation?: "legacy" | "premium";
  /** The page already offers the template elsewhere (premium Risk's empty state). */
  hideTemplate?: boolean;
}) {
  const doc = scope === "instruments" ? "instruments" : "settings";
  const status = useSettings((s) => s.status[doc]);
  const problem = useSettings((s) => s.problem[doc]);
  const announcement = useSettings((s) => s.announcement);
  const template = useSettings((s) => s.template);
  const editing = useSettings((s) => Object.keys(s.editing).length > 0);
  const lastChange = useSettings((s) => s.undo[scope].at(-1)?.label);
  const undoLast = useSettings((s) => s.undoLast);
  const retry = useSettings((s) => s.retry);
  const setStatus = useSettings((s) => s.setStatus);
  const applyTemplate = useSettings((s) => s.applyTemplate);
  const { local, basePath, linkQuery = "" } = useSettingsBackend();
  const premium = presentation === "premium";
  const issues = useIssues();
  const pages = [...new Set((doc === "settings" ? issues.settings : issues.instruments).map((i) => pageOf(i.field)))];
  const elsewhere = status === "invalid" && !pages.includes(scope) ? pages[0] : undefined;
  const unread = useSettings((s) => Object.keys(s.unread).length > 0);
  const failing = status === "failed" || status === "conflict" || status === "invalid" || unread;

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      e.preventDefault();
      undoLast(scope);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scope, undoLast]);

  const text =
    editing && !failing
      ? "Editing… saves when you leave the field."
      : premium && status === "failed"
        ? problem
          ? `Save failed: ${problem}`
          : "Save failed"
        : unread && (status === "saved" || status === "saving")
          ? "Not saved: a time below can't be read."
        : premium && status === "saved"
          ? "Saved"
          : status === "failed" && problem
        ? `Couldn't save: ${problem}`
        : status === "conflict" && problem
          ? problem
          : elsewhere
            ? `Not saved: a problem on ${PAGE_LABELS[elsewhere]}.`
            : STATUS_TEXT[status];

  return (
    <div className="sticky top-14 z-20 -mx-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-background/95 px-1 py-2 backdrop-blur md:top-0">
      <div className={cn("flex min-w-0 items-center gap-2", premium && failing && "flex-wrap")}>
        <p role="status" aria-live="polite" className={cn("flex min-w-0 items-center gap-2 type-label text-muted-foreground", premium && failing && "flex-wrap")}>
          {failing ? <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-ochre" /> : null}
          <span className={cn(premium && failing ? "min-w-0 flex-1 basis-48 wrap-anywhere" : "truncate", failing && "text-foreground")}>{text}</span>
          {local ? (
            <>
              <span aria-hidden>·</span>
              <span className="shrink-0">Lab: nothing is saved</span>
            </>
          ) : null}
          <span className="sr-only">{announcement}</span>
        </p>
        {elsewhere ? (
          <Link href={`${basePath}/${elsewhere}${linkQuery}` as Route} className={cn("type-label shrink-0 text-foreground underline underline-offset-4", premium && "inline-flex items-center max-sm:min-h-11 pointer-coarse:min-h-11")}>
            Go to {PAGE_LABELS[elsewhere]}
          </Link>
        ) : null}
        {status === "failed" ? (
          <Button variant="secondary" size="sm" onClick={() => retry(doc)}>
            <RotateCcw aria-hidden strokeWidth={1.5} /> Retry
          </Button>
        ) : null}
        {status === "conflict" ? (
          <Button variant="secondary" size="sm" onClick={() => (local ? setStatus(doc, "saved") : window.location.reload())}>
            Show the latest
          </Button>
        ) : null}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {template && !hideTemplate ? (
          <Button variant="ghost" size="sm" title={templateNote} onClick={() => applyTemplate(scope)} disabled={status === "conflict"}>
            <LayoutTemplate aria-hidden strokeWidth={1.5} /> Start from {template.label}
          </Button>
        ) : null}
        <Button variant="secondary" size="sm" focusableWhenDisabled className="aria-disabled:opacity-50" disabled={!lastChange || status === "conflict"} onClick={() => undoLast(scope)}>
          <Undo2 aria-hidden strokeWidth={1.5} /> Undo
          {lastChange ? <span className="sr-only">, {lastChange}</span> : null}
        </Button>
      </div>
    </div>
  );
}

/** A name typed in place, committed when you leave the field. */
export function NameInput({ id, value, label, onCommit, invalid, describedBy, className }: { id: string; value: string; label: string; onCommit: (v: string) => void; invalid?: boolean; describedBy?: string; className?: string }) {
  return (
    <Input
      id={id}
      key={value}
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      defaultValue={value}
      onBlur={(e) => {
        const v = e.target.value.replace(/\s+/g, " ").trim();
        if (!v) e.target.value = value;
        else if (v !== value) onCommit(v);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") (e.target as HTMLInputElement).value = value;
      }}
      className={cn("h-8 w-44", className)}
    />
  );
}

/** A problem from core's checks, beside its field, in ochre (Q27 practice). */
export function Issues({ id, messages }: { id: string; messages: readonly string[] }) {
  if (!messages.length) return null;
  return (
    <span id={id} className="type-label flex flex-col gap-0.5 text-warn">
      {[...new Set(messages)].map((m) => (
        <span key={m} className="inline-flex items-start gap-1">
          <TriangleAlert aria-hidden strokeWidth={2} className="mt-0.5 size-3 shrink-0" />
          {m}
        </span>
      ))}
    </span>
  );
}

/**
 * A number typed in place: it commits on Enter or when you leave the field, Escape puts it back.
 * While the typed value differs, the save line says "Editing…" so it never claims "saved".
 */
export function NumberInput({
  id,
  value,
  onCommit,
  label,
  step = 0.1,
  min,
  max,
  className,
  invalid,
  describedBy,
  disabled,
  suffix,
  onClear,
  wrapperClassName,
}: {
  id?: string;
  value: number | null;
  onCommit: (v: number) => void;
  /** Called when the field is emptied; without it an empty field goes back to its value. */
  onClear?: () => void;
  label: string;
  step?: number | "any";
  min?: number;
  max?: number;
  className?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  suffix?: string;
  /** Presentation only: the box around the field and its suffix (premium Risk's 128px field). */
  wrapperClassName?: string;
}) {
  const setEditing = useSettings((s) => s.setEditing);
  const shown = value === null ? "" : String(value);
  const [draft, setDraft] = useState(shown);
  const [prev, setPrev] = useState(shown);
  if (shown !== prev) {
    setPrev(shown);
    setDraft(shown);
  }
  useEffect(() => setEditing(label, draft !== shown), [draft, shown, label, setEditing]);
  useEffect(() => () => setEditing(label, false), [label, setEditing]);
  const commit = () => {
    const v = Number(draft.replace(",", "."));
    if (draft.trim() === "" && onClear) {
      if (value !== null) onClear();
    } else if (draft.trim() === "" || !Number.isFinite(v)) setDraft(shown);
    else if (v !== value) onCommit(v);
  };
  return (
    <span className={cn("inline-flex items-center gap-1", wrapperClassName)}>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        disabled={disabled}
        placeholder={disabled ? "—" : undefined}
        step={step}
        min={min}
        max={max}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") setDraft(shown);
        }}
        className={cn("h-8 w-20 px-2 text-right tabular-nums disabled:bg-transparent", className)}
      />
      {suffix ? <span className="type-body text-muted-foreground">{suffix}</span> : null}
    </span>
  );
}

const two = (n: number) => String(n).padStart(2, "0");
export const clockText = (minutes: number) => `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;

/** Parse a 24-hour "HH:MM" ("H:MM", "0930" and "9.30" too) clock string into minutes from midnight, or null if invalid. */
function parseClock(text: string): number | null {
  const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

/** A 24-hour time of day (HH:MM), as minutes from midnight. Commits when valid HH:MM is typed, on Enter, or on blur; a time it can't read stays, and says so. */
export function TimeInput({
  id,
  value,
  onCommit,
  label,
  invalid,
  describedBy,
  disabled,
  className,
}: {
  id?: string;
  value: number;
  onCommit: (v: number) => void;
  label: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(() => clockText(value));
  const [prevValue, setPrevValue] = useState(value);
  const [unread, setUnread] = useState(false);
  const errorId = useId();
  const reportUnread = useSettings((s) => s.setUnread);
  const reportEditing = useSettings((s) => s.setEditing);
  // Text still being typed counts as an edit, and text that can't be read as not saved (Codex, #271).
  const typing = !unread && text !== clockText(value);
  useEffect(() => reportUnread(errorId, unread), [reportUnread, errorId, unread]);
  useEffect(() => reportEditing(errorId, typing), [reportEditing, errorId, typing]);
  useEffect(() => () => {
    reportUnread(errorId, false);
    reportEditing(errorId, false);
  }, [reportUnread, reportEditing, errorId]);
  if (value !== prevValue) {
    setPrevValue(value);
    setText(clockText(value));
    setUnread(false);
  }
  const commit = (raw: string, normalize: boolean) => {
    const v = parseClock(raw);
    if (v === null) {
      if (normalize) setUnread(true);
      return;
    }
    setUnread(false);
    if (normalize) setText(clockText(v));
    if (v !== value) onCommit(v);
  };
  const field = (
    <Input
      id={id}
      type="text"
      inputMode="numeric"
      placeholder="HH:MM"
      maxLength={5}
      aria-label={label}
      aria-invalid={invalid || unread || undefined}
      aria-describedby={unread ? errorId : describedBy}
      disabled={disabled}
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        setText(next);
        if (/^\d{2}:\d{2}$/.test(next)) commit(next, false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(text, true);
        if (e.key === "Escape") {
          setText(clockText(value));
          setUnread(false);
        }
      }}
      onBlur={() => commit(text, true)}
      className={cn("h-8 w-20 font-mono tabular-nums", className)}
    />
  );
  return (
    <span className="inline-flex flex-col">
      {field}
      {unread ? (
        <span id={errorId} role="alert" className="type-label whitespace-nowrap text-foreground">
          Use HH:MM<span className="sr-only">, 00:00 to 23:59. Not saved.</span>
        </span>
      ) : null}
    </span>
  );
}

/** A rule as a sentence, with its own switch: off means the app doesn't apply it. */
export function RuleRow({
  id,
  on,
  onToggle,
  title,
  children,
  issues,
  disabled,
  hint,
}: {
  id: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  title: string;
  children: ReactNode;
  issues: readonly string[];
  /** No value to start the rule from (no template): it is set by starting from one. */
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <li className="flex flex-col gap-1.5 border-b border-border py-3 last:border-b-0">
      <div className="flex items-start gap-3">
        <Switch id={`${id}-switch`} checked={on} onCheckedChange={onToggle} disabled={disabled && !on} aria-label={title} className="mt-1.5" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={`${id}-switch`} className="type-label text-muted-foreground">
            {title}
          </label>
          <div className={cn("type-body flex flex-wrap items-center gap-x-1.5 gap-y-1", !on && "text-muted-foreground")}>{children}</div>
          {hint ? <span className="type-label text-muted-foreground">{hint}</span> : null}
        </div>
      </div>
      <div className="pl-12">
        <Issues id={`${id}-issues`} messages={issues} />
      </div>
    </li>
  );
}
