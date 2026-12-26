"use client";

/**
 * Debrief on Grade (docs/phases/v2-ai.md, step 2b): rough lines in, suggestions out. Nothing is applied
 * until it is clicked, and no suggestion can mark a rule met, grade the trade or replace a note. The lines
 * stay in this tab: they aren't part of the saved draft.
 */
import { DEBRIEF_MAX_CHARS, debriefRequest, type DebriefRequest, type DebriefSuggestions, type Emotion, type LibraryCategory, type ModelRule, type RuleResults, type TradingModel } from "@chartemis/core";
import { Check, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { failureText } from "@/lib/ai/debrief-words";
import type { DebriefAnswer } from "@/lib/ai/local-model";
import { tagLabel } from "@/lib/tags/label";
import { cn } from "@/lib/utils";

/** What the card runs on, given by the page's provider: the lab's sample, or the model on this PC. */
export interface DebriefSetup {
  /** Who answers, shown under the button: "Sample answer", or the model's name. */
  readonly source: string;
  readonly model: string;
  readonly sampleLines?: string;
  readonly suggest: (request: DebriefRequest, lines: string, signal: AbortSignal) => Promise<DebriefAnswer | { readonly ok: false; readonly message: string }>;
  /** Adds the text to the end of the trade's note, never replacing it. Resolves to what to say. */
  readonly addNote: (tradeId: string, text: string) => Promise<{ readonly ok: boolean; readonly message: string }>;
}

/** Rough lines by trade, so moving between trades in this tab doesn't lose them. Gone on reload. */
const typed = new Map<string, string>();
/** A second click this soon after Suggest is part of the same double-click, not a Stop. */
const DOUBLE_CLICK_MS = 400;

const PICK = "type-label inline-flex min-h-8 items-center gap-1.5 rounded-md px-3 transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10";

export function DebriefCard({
  setup,
  tradeId,
  model,
  categories,
  rules,
  results,
  tagIds,
  autoTags,
  emotion,
  privacy,
  onMissed,
  onTag,
  onEmotion,
}: {
  setup: DebriefSetup;
  tradeId: string;
  model: TradingModel | null;
  categories: readonly LibraryCategory[];
  /** The rules the panel shows now: result-dependent ones wait for Reveal. */
  rules: readonly ModelRule[];
  results: RuleResults;
  tagIds: readonly string[];
  /** Tags the panel added itself (a missed rule, the risk cap): shown as picked, and not removable here. */
  autoTags: ReadonlyMap<string, string>;
  emotion: Emotion | null;
  privacy: boolean;
  onMissed: (rule: ModelRule) => void;
  onTag: (category: LibraryCategory, pickedId: string) => void;
  onEmotion: (emotion: Emotion) => void;
}) {
  const id = useId();
  const [lines, setLines] = useState(() => typed.get(tradeId) ?? setup.sampleLines ?? "");
  const [answer, setAnswer] = useState<{ readonly modelId: string; readonly lines: string; readonly found: DebriefSuggestions } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** What happened to a note's text; another answer's note starts again. */
  const [noted, setNoted] = useState<{ readonly text: string; readonly state: "adding" | "added" | "failed"; readonly message: string } | null>(null);
  const running = useRef<AbortController | null>(null);
  const started = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => () => running.current?.abort(), []);

  const suggest = async (at: number) => {
    if (busy) {
      if (at - started.current < DOUBLE_CLICK_MS) return;
      running.current?.abort();
      running.current = null;
      setBusy(false);
      setProblem(failureText("cancelled", setup.model));
      return;
    }
    if (!model || !lines.trim()) return;
    started.current = at;
    const stop = new AbortController();
    running.current = stop;
    setBusy(true);
    setProblem(null);
    const request = debriefRequest({ model, categories, ruleIds: new Set(rules.map((r) => r.id)) });
    const got = await setup.suggest(request, lines, stop.signal);
    if (running.current !== stop) return;
    running.current = null;
    setBusy(false);
    if (got.ok) setAnswer({ modelId: model.id, lines, found: got.suggestions });
    else setProblem("message" in got ? got.message : got.reason === "cancelled" ? null : failureText(got.reason, setup.model));
  };
  const addNote = async (text: string) => {
    if (noteState === "adding" || noteState === "added" || privacy) return;
    setNoted({ text, state: "adding", message: "" });
    const done = await setup.addNote(tradeId, text).catch(() => ({ ok: false, message: "The note couldn't be saved. Try again." }));
    setNoted({ text, state: done.ok ? "added" : "failed", message: done.message });
  };

  // Another model has other rules and tags, so its suggestions no longer fit.
  const found = answer && answer.modelId === model?.id ? answer.found : null;
  const missed = found?.missed.flatMap((m) => rules.filter((r) => r.id === m.ruleId).map((rule) => ({ rule, words: m.words }))) ?? [];
  const tagGroups = categories.map((category) => ({ category, tags: category.tags.filter((t) => found?.tagIds.includes(t.id)) })).filter((g) => g.tags.length > 0);
  const count = missed.length + tagGroups.reduce((n, g) => n + g.tags.length, 0) + (found?.emotion ? 1 : 0);
  const noteState = found && noted?.text === found.note ? noted.state : "idle";
  const summary = () => {
    if (busy) return "Reading your lines…";
    if (!model) return "Pick the trade's model first.";
    if (answer && !found) return "The model changed. Suggest again.";
    if (!found) return setup.source;
    if (answer && answer.lines !== lines) return "Your lines changed since these suggestions. Suggest again.";
    if (count === 0 && !found.note) return "Nothing found. Add a little more detail.";
    return `${count} ${count === 1 ? "suggestion" : "suggestions"}${found.note ? " and a note" : ""} · ${setup.source}`;
  };

  return (
    <section aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-3 p-4">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="type-card-title">
          Debrief
        </h2>
        <p id={`${id}-hint`} className="type-label text-muted-foreground">
          Type what happened in rough lines. You choose what to keep.
        </p>
      </div>
      <Textarea
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-hint`}
        value={lines}
        maxLength={DEBRIEF_MAX_CHARS}
        onChange={(e) => {
          typed.set(tradeId, e.target.value);
          setLines(e.target.value);
        }}
        placeholder="chased it, market order. dxy hadn't closed back in yet. cut it early"
        className={cn("field-sizing-content max-h-64 min-h-24", privacy && "blur-sm focus:blur-none")}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button ref={button} variant="outline" className="min-w-20" disabled={!busy && (!model || !lines.trim())} onClick={(e) => void suggest(e.timeStamp)}>
          {busy ? "Stop" : "Suggest"}
        </Button>
        {found && !busy ? (
          <Button
            variant="ghost"
            onClick={() => {
              setAnswer(null);
              button.current?.focus();
            }}
          >
            Hide suggestions
          </Button>
        ) : null}
        <p role="status" className="type-label min-w-0 text-muted-foreground">
          {summary()}
        </p>
      </div>
      {problem ? (
        <p role="alert" className="type-body text-warn">
          {problem}
        </p>
      ) : null}
      {found ? (
        <div className="flex max-w-3xl flex-col gap-4 border-t border-hairline pt-4">
          <div className="flex flex-col gap-2">
            <h3 className="type-label font-medium">Missed rules</h3>
            {missed.length === 0 ? <p className="type-body text-muted-foreground">None found in your lines.</p> : null}
            <ul className="flex flex-col gap-3 empty:hidden">
              {missed.map(({ rule, words }) => {
                const marked = results[rule.id] === "missed";
                return (
                  <li key={rule.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="flex min-w-0 flex-1 basis-60 flex-col gap-0.5">
                      <p className="type-body">
                        {rule.text}
                        {rule.kind === "hard" ? <span className="text-muted-foreground"> · Hard rule</span> : null}
                      </p>
                      <p className="type-label text-muted-foreground">{privacy ? "Your words are hidden in privacy view." : `You wrote: “${words}”`}</p>
                    </div>
                    <Button variant="outline" aria-label={`${marked ? "Marked missed" : "Mark missed"}: ${rule.text}`} aria-disabled={marked || undefined} data-own-enter className="aria-disabled:cursor-default aria-disabled:text-muted-foreground" onClick={() => (marked ? undefined : onMissed(rule))}>
                      {marked ? (
                        <>
                          <Check aria-hidden strokeWidth={1.5} className="size-4" /> Marked missed
                        </>
                      ) : (
                        "Mark missed"
                      )}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
          {tagGroups.map(({ category, tags }) => (
            <div key={category.id} role="group" aria-labelledby={`${id}-${category.id}`} className="flex flex-col gap-2">
              <h3 id={`${id}-${category.id}`} className="type-label font-medium">
                {category.label}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => {
                  const by = autoTags.has(tag.id);
                  const on = by || tagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      aria-pressed={on}
                      aria-disabled={by || undefined}
                      data-own-enter
                      onClick={() => (by ? undefined : onTag(category, tag.id))}
                      className={cn(PICK, on ? (category.kind === "mistakes" ? "chip-warn" : "chip-on") : "chip-off")}
                    >
                      {on ? <Check aria-hidden strokeWidth={1.5} className="size-3.5" /> : null}
                      {tagLabel(tag.value, model?.name)}
                      {by ? <span className="type-micro text-muted-foreground">· added for you</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {found.emotion ? (
            <div role="group" aria-labelledby={`${id}-emotion`} className="flex flex-col gap-2">
              <h3 id={`${id}-emotion`} className="type-label font-medium">
                Emotion
              </h3>
              <div>
                <button type="button" aria-pressed={emotion === found.emotion} onClick={() => onEmotion(found.emotion!)} className={cn(PICK, emotion === found.emotion ? "chip-on" : "chip-off")}>
                  {emotion === found.emotion ? <Check aria-hidden strokeWidth={1.5} className="size-3.5" /> : null}
                  {found.emotion}
                </button>
              </div>
            </div>
          ) : null}
          {found.note ? (
            <div className="flex flex-col items-start gap-2">
              <h3 className="type-label font-medium">Note</h3>
              <p className="type-body max-w-prose">{privacy ? "Hidden in privacy view." : found.note}</p>
              {found.unsaid.length && !privacy ? (
                <p className="type-label flex items-start gap-1.5">
                  <TriangleAlert aria-hidden strokeWidth={1.5} className="mt-0.5 size-3.5 shrink-0 text-ochre" />
                  Check {found.unsaid.join(", ")}: not in your lines.
                </p>
              ) : null}
              <Button variant="outline" aria-disabled={noteState === "added" || noteState === "adding" || privacy || undefined} data-own-enter className="aria-disabled:cursor-default aria-disabled:text-muted-foreground" onClick={() => void addNote(found.note)}>
                {noteState === "added" ? (
                  <>
                    <Check aria-hidden strokeWidth={1.5} className="size-4" /> Added to note
                  </>
                ) : noteState === "adding" ? (
                  "Adding…"
                ) : (
                  "Add to note"
                )}
              </Button>
              <p role="status" className={cn("type-label empty:-mt-2", noteState === "failed" ? "text-warn" : "text-muted-foreground")}>
                {privacy ? "Turn off privacy to read and add the note." : noteState === "idle" ? "" : noted?.message}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
