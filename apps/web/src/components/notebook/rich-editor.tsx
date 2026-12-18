"use client";

import type { NoteDoc } from "@chartemis/core";
import { Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Heading2, Italic, Link as LinkIcon, List, ListOrdered, Quote, Redo2, Strikethrough, Underline, Undo2, type LucideIcon } from "lucide-react";
import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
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

const toolClass = "inline-flex size-7 items-center justify-center rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 in-data-[design=premium]:max-sm:size-11 in-data-[design=premium]:pointer-coarse:size-11";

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
}: {
  /** The body it opens with; remount (a new `key`) to load another. */
  initial: NoteDoc;
  onChange?: (doc: NoteDoc) => void;
  readOnly?: boolean;
  placeholder?: string;
  label: string;
  className?: string;
}) {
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
        class: "note-prose min-h-48 rounded-md bg-surface px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring",
      },
    },
    onUpdate: ({ editor: e }) => onChange?.(e.getJSON() as NoteDoc),
  });
  if (!editor) return <div aria-hidden className={cn("min-h-48 rounded-md bg-surface", className)} />;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      {readOnly ? null : <Toolbar editor={editor} disabled={readOnly} />}
      <EditorContent editor={editor} />
    </div>
  );
}
