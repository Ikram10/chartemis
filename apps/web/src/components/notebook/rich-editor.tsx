"use client";

import type { NoteDoc } from "@chartemis/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  Bold,
  Ellipsis,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";

/**
 * The note editor (4E-i, TipTap): text, headings, lists, quotes, code and links, the node and mark
 * types core and 0024 accept. Links are web or mail links only; they open in a new tab and never run
 * script. The body is the editor's JSON; the parent saves it.
 */
const LINK = /^(https?:|mailto:)/i;

export const editorExtensions = (placeholder: string) => [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      autolink: true,
      defaultProtocol: "https",
      protocols: ["http", "https", "mailto"],
      isAllowedUri: (url) => LINK.test(url),
      HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
    },
  }),
  Placeholder.configure({ placeholder }),
];

interface ToolButton {
  readonly id: string;
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly active: (e: Editor) => boolean;
  readonly disabled?: (e: Editor) => boolean;
  readonly run: (e: Editor) => void;
}

const MARKS: readonly ToolButton[] = [
  { id: "bold", label: "Bold", Icon: Bold, active: (e) => e.isActive("bold"), run: (e) => e.chain().focus().toggleBold().run() },
  { id: "italic", label: "Italic", Icon: Italic, active: (e) => e.isActive("italic"), run: (e) => e.chain().focus().toggleItalic().run() },
  { id: "underline", label: "Underline", Icon: Underline, active: (e) => e.isActive("underline"), run: (e) => e.chain().focus().toggleUnderline().run() },
  { id: "strike", label: "Strikethrough", Icon: Strikethrough, active: (e) => e.isActive("strike"), run: (e) => e.chain().focus().toggleStrike().run() },
];
const BLOCKS: readonly ToolButton[] = [
  { id: "heading", label: "Heading", Icon: Heading2, active: (e) => e.isActive("heading", { level: 2 }), run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: "bullets", label: "Bulleted list", Icon: List, active: (e) => e.isActive("bulletList"), run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: "numbers", label: "Numbered list", Icon: ListOrdered, active: (e) => e.isActive("orderedList"), run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: "quote", label: "Quote", Icon: Quote, active: (e) => e.isActive("blockquote"), run: (e) => e.chain().focus().toggleBlockquote().run() },
];

/** Priority-ordered tools for S3A width-aware grouping (F5): highest priority stay visible first. */
const PREMIUM_TOOLS: readonly ToolButton[] = [
  { id: "bold", label: "Bold", Icon: Bold, active: (e) => e.isActive("bold"), run: (e) => e.chain().focus().toggleBold().run() },
  { id: "italic", label: "Italic", Icon: Italic, active: (e) => e.isActive("italic"), run: (e) => e.chain().focus().toggleItalic().run() },
  { id: "heading", label: "Heading 2", Icon: Heading2, active: (e) => e.isActive("heading", { level: 2 }), run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: "bullets", label: "Bulleted list", Icon: List, active: (e) => e.isActive("bulletList"), run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: "undo", label: "Undo", Icon: Undo2, active: () => false, disabled: (e) => !e.can().undo(), run: (e) => e.chain().focus().undo().run() },
  { id: "redo", label: "Redo", Icon: Redo2, active: () => false, disabled: (e) => !e.can().redo(), run: (e) => e.chain().focus().redo().run() },
  { id: "heading3", label: "Heading 3", Icon: Heading3, active: (e) => e.isActive("heading", { level: 3 }), run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { id: "link", label: "Link", Icon: LinkIcon, active: (e) => e.isActive("link"), run: () => {} },
  { id: "underline", label: "Underline", Icon: Underline, active: (e) => e.isActive("underline"), run: (e) => e.chain().focus().toggleUnderline().run() },
  { id: "strike", label: "Strikethrough", Icon: Strikethrough, active: (e) => e.isActive("strike"), run: (e) => e.chain().focus().toggleStrike().run() },
  { id: "numbers", label: "Numbered list", Icon: ListOrdered, active: (e) => e.isActive("orderedList"), run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: "quote", label: "Quote", Icon: Quote, active: (e) => e.isActive("blockquote"), run: (e) => e.chain().focus().toggleBlockquote().run() },
];

const toolClass = "inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 max-sm:size-11 pointer-coarse:size-11";

const premiumToolClass =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors duration-(--duration-ui) hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-45 max-sm:size-11 pointer-coarse:size-11";

function Toolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      active: Object.fromEntries([...MARKS, ...BLOCKS].map((b) => [b.id, b.active(e)])),
      link: e.isActive("link"),
      href: (e.getAttributes("link").href as string | undefined) ?? "",
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkId = useId();
  const tool = (b: ToolButton) => (
    <button key={b.id} type="button" disabled={disabled} aria-label={b.label} aria-pressed={state.active[b.id] ?? false} onClick={() => b.run(editor)} className={cn(toolClass, state.active[b.id] && "segment-active")}>
      <b.Icon aria-hidden strokeWidth={1.5} className="size-4" />
    </button>
  );
  const applyLink = (e: FormEvent) => {
    e.preventDefault();
    const url = href.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkOpen(false);
      return;
    }
    const full = LINK.test(url) ? url : /^[a-z][a-z0-9+.-]*:/i.test(url) ? null : `https://${url}`;
    if (!full) {
      setLinkError("Links must start with http://, https:// or mailto:.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: full }).run();
    setLinkOpen(false);
  };
  return (
    <div className="flex flex-col gap-2">
      <div role="toolbar" aria-label="Text formatting" className="flex min-h-10 flex-wrap items-center gap-1 rounded-md bg-raised px-1.5 py-1.5">
        {MARKS.map(tool)}
        <button
          type="button"
          disabled={disabled}
          aria-label="Link"
          aria-pressed={state.link}
          aria-expanded={linkOpen}
          onClick={() => {
            setHref(state.href);
            setLinkError(null);
            setLinkOpen((o) => !o);
          }}
          className={cn(toolClass, state.link && "segment-active")}
        >
          <LinkIcon aria-hidden strokeWidth={1.5} className="size-4" />
        </button>
        <Separator orientation="vertical" className="mx-1 h-5" />
        {BLOCKS.map(tool)}
        <Separator orientation="vertical" className="mx-1 h-5" />
        <button type="button" disabled={disabled || !state.canUndo} aria-label="Undo" onClick={() => editor.chain().focus().undo().run()} className={toolClass}>
          <Undo2 aria-hidden strokeWidth={1.5} className="size-4" />
        </button>
        <button type="button" disabled={disabled || !state.canRedo} aria-label="Redo" onClick={() => editor.chain().focus().redo().run()} className={toolClass}>
          <Redo2 aria-hidden strokeWidth={1.5} className="size-4" />
        </button>
      </div>
      {linkOpen ? (
        <form onSubmit={applyLink} className="flex flex-wrap items-start gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={linkId} className="sr-only">
              Link address
            </label>
            <Input
              id={linkId}
              autoFocus
              value={href}
              placeholder="https://"
              aria-invalid={linkError ? true : undefined}
              aria-describedby={linkError ? `${linkId}-error` : undefined}
              onChange={(e) => {
                setHref(e.target.value);
                setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  setLinkOpen(false);
                  editor.commands.focus();
                }
              }}
              className="h-8"
            />
            {linkError ? (
              <p id={`${linkId}-error`} className="type-label text-warn">
                {linkError}
              </p>
            ) : null}
          </div>
          <Button type="submit" size="sm" variant="secondary">
            {href.trim() ? "Apply link" : "Remove link"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

/**
 * S3A Contextual Formatting Toolbar (N-1 Option A, F1 stable Template button, F3 error-row & flexible min tools,
 * F4 dynamic sticky offset, F5 zero-jump mobile stability & width-aware More menu):
 * - ONE single stable Template button remains mounted in the right utility slot across idle/editing & mobile/desktop.
 * - Single primary row (40px desktop, 44px mobile/coarse) prevents vertical layout jumps on focus/blur (F5).
 * - Lengthy save errors/conflicts wrap cleanly in a dedicated row below without colliding with formatting tools (F3).
 * - Zero unconditional minimum visible tools; zero horizontal scroll; 44x44px coarse targets.
 */
function PremiumToolbar({
  editor,
  disabled,
  editing,
  moreOpen,
  onMoreOpenChange,
  linkOpen,
  onLinkOpenChange,
  utilityLeft,
  utilityRight,
  hasSaveError = false,
  utilityRef,
}: {
  readonly editor: Editor;
  readonly disabled: boolean;
  readonly editing: boolean;
  readonly moreOpen: boolean;
  readonly onMoreOpenChange: (open: boolean) => void;
  readonly linkOpen: boolean;
  readonly onLinkOpenChange: (open: boolean) => void;
  readonly utilityLeft?: ReactNode;
  readonly utilityRight?: ReactNode;
  readonly hasSaveError?: boolean;
  readonly utilityRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      active: Object.fromEntries(PREMIUM_TOOLS.map((b) => [b.id, b.active(e)])),
      disabled: Object.fromEntries(PREMIUM_TOOLS.map((b) => [b.id, b.disabled ? b.disabled(e) : false])),
      href: (e.getAttributes("link").href as string | undefined) ?? "",
    }),
  });
  const [href, setHref] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const linkId = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackWidth, setTrackWidth] = useState<number>(0);
  const [coarseOrNarrow, setCoarseOrNarrow] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639.98px), (pointer: coarse)");
    const updateMq = () => setCoarseOrNarrow(mq.matches);
    updateMq();
    mq.addEventListener("change", updateMq);
    return () => mq.removeEventListener("change", updateMq);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => setTrackWidth(el.getBoundingClientRect().width);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const btnStep = coarseOrNarrow ? 48 : 36; // 44px + 4px gap on mobile/coarse, 32px + 4px gap on desktop
  const available = trackWidth;
  const allFit = available > 0 && PREMIUM_TOOLS.length * btnStep <= available;
  // F3: No unconditional minimum of 3 tools — gracefully degrade to 2, 1, or 0 + More so controls never collide.
  const maxVisible = allFit
    ? PREMIUM_TOOLS.length
    : available > 0
      ? Math.max(0, Math.floor((available - btnStep) / btnStep))
      : 0;
  const visibleTools = PREMIUM_TOOLS.slice(0, maxVisible);
  const overflowTools = PREMIUM_TOOLS.slice(maxVisible);

  const openLinkEditor = () => {
    setHref(state.href);
    setLinkError(null);
    onLinkOpenChange(!linkOpen);
  };

  const runTool = (b: ToolButton) => {
    if (b.id === "link") {
      openLinkEditor();
      return;
    }
    b.run(editor);
  };

  const applyLink = (e: FormEvent) => {
    e.preventDefault();
    const url = href.trim();
    if (!url) {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      onLinkOpenChange(false);
      return;
    }
    const full = LINK.test(url) ? url : /^[a-z][a-z0-9+.-]*:/i.test(url) ? null : `https://${url}`;
    if (!full) {
      setLinkError("Links must start with http://, https:// or mailto:.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: full }).run();
    onLinkOpenChange(false);
  };

  const showFormatting = editing || moreOpen || linkOpen;

  return (
    <div
      data-slot="premium-editor-toolbar"
      data-editing={showFormatting ? "true" : "false"}
      className="sticky transition-none top-[var(--notebook-sticky-top,56px)] z-20 flex flex-col gap-1.5 bg-surface py-1 md:top-[var(--notebook-sticky-top,80px)]"
    >
      {/* Single stable primary row across idle/editing & mobile/desktop (F1 + F5 zero vertical jump) */}
      <div
        className={cn(
          "flex min-h-10 items-center justify-between gap-2 rounded-[8px] px-1.5 transition-colors duration-(--duration-ui) max-sm:min-h-11 pointer-coarse:min-h-11",
          showFormatting ? "border border-hairline bg-raised" : "border border-transparent bg-transparent",
        )}
      >
        <div ref={trackRef} className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {showFormatting ? (
            <div role="toolbar" aria-label="Text formatting" className="flex min-w-0 items-center gap-1">
              {visibleTools.map((b) => {
                const isDisabled = disabled || (state.disabled[b.id] ?? false);
                const isActive = state.active[b.id] ?? false;
                const isLink = b.id === "link";
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={isDisabled}
                    aria-label={b.label}
                    aria-pressed={b.id === "undo" || b.id === "redo" ? undefined : isActive}
                    aria-expanded={isLink ? linkOpen : undefined}
                    onMouseDown={(e) => {
                      // Keep TipTap selection intact when clicking formatting buttons.
                      e.preventDefault();
                    }}
                    onClick={() => runTool(b)}
                    className={cn(premiumToolClass, isActive && "segment-active text-foreground")}
                  >
                    <b.Icon aria-hidden strokeWidth={1.5} className="size-4" />
                  </button>
                );
              })}
              {overflowTools.length > 0 ? (
                <DropdownMenu open={moreOpen} onOpenChange={onMoreOpenChange}>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        disabled={disabled}
                        aria-label="More formatting options"
                        aria-expanded={moreOpen}
                        className={cn(
                          premiumToolClass,
                          overflowTools.some((t) => state.active[t.id]) && "segment-active text-foreground",
                        )}
                      />
                    }
                  >
                    <Ellipsis aria-hidden strokeWidth={1.5} className="size-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-44">
                    {overflowTools.map((b) => {
                      const isDisabled = disabled || (state.disabled[b.id] ?? false);
                      const isActive = state.active[b.id] ?? false;
                      return (
                        <DropdownMenuItem
                          key={b.id}
                          disabled={isDisabled}
                          onClick={() => runTool(b)}
                          className={cn("min-h-9 gap-2 max-sm:min-h-11 pointer-coarse:min-h-11", isActive && "font-medium text-foreground")}
                        >
                          <b.Icon aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
                          <span className="flex-1">{b.label}</span>
                          {isActive ? (
                            <span aria-hidden className="type-micro text-muted-foreground">
                              On
                            </span>
                          ) : null}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* ONE stable utility cluster mounted across idle/editing & mobile/desktop (F1) */}
        <div ref={utilityRef} className="flex shrink-0 items-center gap-2">
          {showFormatting && utilityLeft ? <Separator orientation="vertical" className="hidden h-5 sm:block" /> : null}
          {utilityLeft}
          {!hasSaveError && utilityRight ? <div className="hidden shrink-0 sm:block">{utilityRight}</div> : null}
        </div>
      </div>

      {/* F3: Dedicated wrapping feedback row for save errors / conflicts so text never collides with formatting tools */}
      {hasSaveError && utilityRight ? (
        <div data-slot="premium-editor-error-row" className="rounded-[8px] border border-hairline bg-raised px-3 py-2">
          {utilityRight}
        </div>
      ) : null}

      {/* Mobile healthy status line (reserved 18px height so Saved/Saving never shifts prose) */}
      {!hasSaveError && utilityRight ? <div className="min-h-[18px] px-1.5 sm:hidden">{utilityRight}</div> : null}

      {linkOpen ? (
        <form onSubmit={applyLink} className="flex flex-wrap items-start gap-2 rounded-[8px] border border-hairline bg-raised p-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={linkId} className="sr-only">
              Link address
            </label>
            <Input
              id={linkId}
              autoFocus
              value={href}
              placeholder="https://"
              aria-invalid={linkError ? true : undefined}
              aria-describedby={linkError ? `${linkId}-error` : undefined}
              onChange={(e) => {
                setHref(e.target.value);
                setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  onLinkOpenChange(false);
                  editor.commands.focus();
                }
              }}
              className="h-9 max-sm:h-11 max-sm:text-base"
            />
            {linkError ? (
              <p id={`${linkId}-error`} className="type-label text-warn">
                {linkError}
              </p>
            ) : null}
          </div>
          <Button type="submit" size="sm" variant="secondary" className="min-h-9 max-sm:min-h-11 pointer-coarse:min-h-11">
            {href.trim() ? "Apply link" : "Remove link"}
          </Button>
        </form>
      ) : null}
    </div>
  );
}

const noop = () => () => {};

/** The editor runs in the browser only (TipTap makes ids as it starts), so a prerender shows its shape. */
export function RichEditor(props: Parameters<typeof RichEditorInner>[0]) {
  const client = useSyncExternalStore(noop, () => true, () => false);
  return client ? <RichEditorInner {...props} /> : <div aria-hidden className={cn("min-h-48 rounded-md bg-surface", props.className)} />;
}

function RichEditorInner({
  initial,
  onChange,
  readOnly = false,
  placeholder = "Write your note…",
  label,
  className,
  premium = false,
  utilityLeft,
  utilityRight,
  hasSaveError = false,
}: {
  /** The body it opens with; remount (a new `key`) to load another. */
  initial: NoteDoc;
  onChange?: (doc: NoteDoc) => void;
  readOnly?: boolean;
  placeholder?: string;
  label: string;
  className?: string;
  /** S3A default-off premium document surface & contextual toolbar. */
  premium?: boolean;
  /** Rendered inside the S3A reserved toolbar strip (e.g., Template button). */
  utilityLeft?: ReactNode;
  /** Rendered inside the S3A reserved toolbar strip (e.g., Save status). */
  utilityRight?: ReactNode;
  /** F3: Moves lengthy save error/conflict feedback to a dedicated wrapping row below the toolbar. */
  hasSaveError?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const utilityRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    extensions: editorExtensions(placeholder),
    content: initial as JSONContent,
    editable: !readOnly,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        "aria-label": label,
        "aria-multiline": "true",
        role: "textbox",
        class: premium
          ? "note-prose min-h-48 rounded-md bg-transparent px-0.5 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-surface scroll-mt-[calc(var(--notebook-sticky-top,80px)+56px)] [&>*]:max-w-[74ch] [&_h3]:text-[17px] [&_h3]:leading-[24px] [&_h3]:font-semibold [&_h1]:mt-5 [&_h2]:mt-5 [&_h3]:mt-4 [&>*:first-child]:mt-0"
          : "note-prose min-h-48 rounded-md bg-surface px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
      },
    },
    onUpdate: ({ editor: e }) => onChange?.(e.getJSON() as NoteDoc),
  });

  if (!editor) return <div aria-hidden className={cn("min-h-48 rounded-md bg-surface", className)} />;

  if (premium) {
    return (
      <div
        className={cn("flex flex-col gap-2", className)}
        onFocusCapture={(e) => {
          if (readOnly) return;
          // F1: Focusing the idle utility cluster (Template / Reload) does not force toolbar mode or unmount the focused button.
          if (!editing && utilityRef.current?.contains(e.target as Node)) return;
          setEditing(true);
        }}
        onBlurCapture={(e) => {
          if (moreOpen || linkOpen) return;
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setEditing(false);
          }
        }}
      >
        {readOnly ? null : (
          <PremiumToolbar
            editor={editor}
            disabled={readOnly}
            editing={editing}
            moreOpen={moreOpen}
            onMoreOpenChange={(o) => {
              setMoreOpen(o);
              if (o) setEditing(true);
            }}
            linkOpen={linkOpen}
            onLinkOpenChange={(o) => {
              setLinkOpen(o);
              if (o) setEditing(true);
            }}
            utilityLeft={utilityLeft}
            utilityRight={utilityRight}
            hasSaveError={hasSaveError}
            utilityRef={utilityRef}
          />
        )}
        <EditorContent editor={editor} />
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {readOnly ? null : <Toolbar editor={editor} disabled={readOnly} />}
      <EditorContent editor={editor} />
    </div>
  );
}
