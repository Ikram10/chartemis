"use client";

/**
 * The grade panel (3R-iii, ux-review §4.3): one trade, the screenshot and key numbers beside the
 * model's rules, tags and emotion, with the score and verdict live in a sticky footer. Keyboard
 * first; no key works while you type in a field. Lab only: grades are held in memory.
 */
import { DebriefCard } from "./debrief-card";
import { DraftConflictNote } from "./draft-conflict";
import {
  activeGroups,
  RULES,
  AUTO_CHECK_LABELS,
  RULE_KIND_LABELS,
  snapshotOf,
  tagsForTrade,
  type Emotion,
  type GradeScore,
  type GradeSnapshot,
  type LibraryCategory,
  type ModelRule,
  type RuleResult,
  type Verdict,
} from "@chartemis/core";
import { Check, EyeOff, ImageUp, Lock, Minus, TriangleAlert, Undo2, X } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { verdictLabel } from "@/lib/grading/labels";
import { ExecutionStarsPicker, GradeMark } from "@/components/grade-mark";
import { DataQualityFlag, NoStopFlag, RuleBreakBadge } from "@/components/flags";
import { InfoTip } from "@/components/info-tip";
import { RValue } from "@/components/r-value";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  applyPreset,
  autoResults,
  withFreshAuto,
  gradeView,
  nextInQueue,
  RISK_CAP_TAG_SOURCE,
  riskPctText,
  startingModel,
  tagValueIn,
  type GradePreset,
} from "@/lib/grading/engine";
import {
  isOutcomeScopedRule,
  matchingOutcomeScopedRules,
  projectHiddenGrade,
  writeHideResultsPreference,
} from "@/lib/grading/hidden-projection";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { useGradingContext } from "./grading-context";
import { QUEUE_BAR, QueueArrows, QueueMenu, QueuePosition } from "./queue-bar";
import { resultLook } from "./result-style";
import { formatR, rangeLabel, pairLabel } from "@/lib/format";
import { formatPrice, priceDigitsOf } from "@/components/trade/price-format";
import { cn } from "@/lib/utils";
import { STAMP_MS, markSaved, savedJustNow } from "@/lib/grading/moment";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { ScoreRing, scoreText } from "./score-ring";
import { ShortcutSheet } from "@/components/shell/shortcut-sheet";
import { GRADE_KEYS, isTypingTarget } from "./keys";
import { tagLabel } from "@/lib/tags/label";


/** The lab timer's clock, read in handlers and effects only. */
const clock = () => Date.now();

const subscribeOnline = (onStoreChange: () => void) => {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
};
const noopSubscribe = () => () => {};
const getOnlineSnapshot = () => navigator.onLine;
const getOnlineServerSnapshot = () => true;

function useOnlineStatus(enabled: boolean): boolean {
  return useSyncExternalStore(enabled ? subscribeOnline : noopSubscribe, enabled ? getOnlineSnapshot : getOnlineServerSnapshot, getOnlineServerSnapshot);
}

function hasDraftProgress(d: {
  readonly discretionary: boolean;
  readonly results: Readonly<Record<string, unknown>>;
  readonly tagIds: readonly string[];
  readonly emotion: unknown;
  readonly executionStars?: number | null;
  readonly stopText: string;
}): boolean {
  return (
    d.discretionary ||
    Object.keys(d.results).length > 0 ||
    d.tagIds.length > 0 ||
    d.emotion !== null ||
    (d.executionStars ?? null) !== null ||
    d.stopText.trim() !== ""
  );
}

const RESULT_LABEL: Readonly<Record<RuleResult, string>> = { met: "Met", missed: "Missed", na: "N/A" };

/** One rule: its key, text, kind, and Met / Missed / N/A; a reason line when missed. */
function RuleRow({
  rule,
  keyNumber,
  nextRef,
  firstRadioRef,
  result,
  reason,
  onSet,
  onReason,
  reasonRef,
  onDone,
  discretionary,
  resultDependent = false,
}: {
  rule: ModelRule;
  /** The number key that picks this rule in the focused section; on the row as data, never shown. */
  keyNumber: number | null;
  nextRef?: React.Ref<HTMLButtonElement>;
  firstRadioRef?: (el: HTMLButtonElement | null) => void;
  result: RuleResult | undefined;
  reason: string;
  onSet: (r: RuleResult) => void;
  onReason: (text: string) => void;
  reasonRef?: (el: HTMLInputElement | null) => void;
  /** Escape in the reason field: back to the panel. */
  onDone: () => void;
  /** A discretionary trade: a hard miss is not a rule break (Q101), so it isn't crimson (Q19). */
  discretionary: boolean;
  /** Newly unlocked outcome-scoped rule after Reveal in results-hidden mode. */
  resultDependent?: boolean;
}) {
  const id = useId();
  const options: RuleResult[] = rule.kind === "check" ? ["met", "missed", "na"] : ["met", "missed"];
  if (rule.kind === "info") {
    return (
      <li className="flex items-start gap-3 py-1.5">
        <p className="type-label text-muted-foreground">
          <span className="font-medium">Info · </span>
          {rule.text}
        </p>
      </li>
    );
  }
  return (
    <li className="flex flex-col gap-1.5 py-1.5" data-key={keyNumber ?? undefined}>
      {/* On a phone the Met / Missed / N/A control takes its own line under the rule text (V1.1 P0-8). */}
      <div className="flex items-start gap-3 max-sm:flex-wrap">
        {/* Number keys still pick a rule in the focused section; the key isn't shown (Ikram, 8 Dec 2026). */}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5 max-sm:basis-full">
          <p id={`${id}-text`} className="type-body">
            {rule.text}
          </p>
          {rule.autoCheck ? (
            <span
              title={`Auto-checked (${AUTO_CHECK_LABELS[rule.autoCheck].toLowerCase()}) — change it if it's wrong.`}
              className="type-micro inline-flex w-fit items-center rounded-sm border border-[var(--control-border)] bg-raised px-1.5 py-0.5 text-moonlight"
            >
              Auto-checked · editable
            </span>
          ) : null}
          {resultDependent ? (
            <span className="type-micro inline-flex w-fit items-center rounded-sm border border-[var(--control-border)] bg-raised px-1.5 py-0.5 text-muted-foreground">
              Result-dependent
            </span>
          ) : null}
          {rule.kind === "hard" ? (
            <span className="flex flex-wrap items-center gap-2">
              <span title="A miss is a rule break, whatever the score" className="type-label inline-flex items-center gap-1 text-muted-foreground">
                <Lock aria-hidden strokeWidth={1.5} className="size-3" />
                {RULE_KIND_LABELS.hard}
              </span>
              {result === "missed" && !discretionary ? <RuleBreakBadge /> : null}
            </span>
          ) : null}
        </div>
        <div
          role="radiogroup"
          aria-labelledby={`${id}-text`}
          className="flex shrink-0 gap-0.5 rounded-md bg-raised p-0.5"
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]')];
            const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
            if (i < 0) return;
            e.preventDefault();
            e.stopPropagation();
            const nextIndex = (i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length;
            buttons[nextIndex]?.focus();
          }}
        >
          {options.map((o, idx) => {
            const checked = result === o;
            const tabbable = checked || (result === undefined && idx === 0);
            const look = resultLook(o, checked, rule.kind === "hard" ? "hard" : "check", discretionary);
            const Icon = look.icon === "check" ? Check : look.icon === "x" ? X : look.icon === "minus" ? Minus : null;
            return (
              <button
                key={o}
                ref={
                  idx === 0
                    ? (el) => {
                        firstRadioRef?.(el);
                        if (typeof nextRef === "function") nextRef(el);
                        else if (nextRef && "current" in nextRef) (nextRef as { current: HTMLButtonElement | null }).current = el;
                      }
                    : undefined
                }
                type="button"
                role="radio"
                aria-checked={checked}
                tabIndex={tabbable ? 0 : -1}
                onClick={() => onSet(o)}
                className={cn(
                  "type-label inline-flex h-7 items-center gap-1 rounded-sm px-2 transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10 max-sm:px-3",
                  nextRef && idx === 0 && "focus:outline-2 focus:outline-offset-2 focus:outline-ring",
                  look.className,
                )}
              >
                {Icon ? <Icon aria-hidden strokeWidth={2.5} className={cn("size-3", look.icon === "check" && "text-laurel")} /> : null}
                {RESULT_LABEL[o]}
              </button>
            );
          })}
        </div>
      </div>
      {result === "missed" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-reason`} className="type-label text-muted-foreground">
            {rule.kind === "hard" ? "Reason (needed for a hard rule)" : "Reason (optional)"}
          </label>
          <Input
            ref={reasonRef}
            id={`${id}-reason`}
            value={reason}
            onChange={(e) => onReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                onDone();
              }
            }}
            aria-invalid={rule.kind === "hard" && !reason.trim() ? true : undefined}
            className="h-8"
            autoComplete="off"
          />
        </div>
      ) : null}
    </li>
  );
}

/** The rail's emotion row (optional): one pick, a second click clears it. Arrow keys move along it. */
function EmotionPicks({ chosen, onPick, groupRef }: { chosen: Emotion | null; onPick: (em: Emotion) => void; groupRef: (el: HTMLDivElement | null) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <p id={id} className="type-label text-muted-foreground">
        Emotion · optional
      </p>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-labelledby={id}
        className="flex flex-col gap-1.5"
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
          const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
          if (i < 0) return;
          e.preventDefault();
          buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
        }}
      >
        {(["positive", "negative"] as const).map((side, sideIdx) => (
          <div key={side} className="flex flex-wrap items-center gap-1.5">
            <span className="type-micro w-16 text-muted-foreground">{side === "positive" ? "Positive" : "Negative"}</span>
            {RULES.emotions.value[side].map((em: Emotion, emIdx: number) => {
              const checked = chosen === em;
              const tabbable = checked || (chosen === null && sideIdx === 0 && emIdx === 0);
              return (
          <button
            key={em}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={tabbable ? 0 : -1}
            onClick={() => onPick(em)}
            className={cn(
              "type-label inline-flex h-7 items-center gap-1 rounded-sm px-2 transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10 max-sm:px-3",
              checked ? "chip-on" : "chip-off",
            )}
          >
            {checked ? <Check aria-hidden strokeWidth={2.5} className="size-3" /> : null}
            {em}
          </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Chips for one tag category: a radio group when it is pick-one. Arrow keys move along it. */
function ChipGroup({
  category,
  chosen,
  auto,
  onToggle,
  groupRef,
  model,
}: {
  category: LibraryCategory;
  chosen: readonly string[];
  auto: ReadonlyMap<string, string>;
  onToggle: (pickedId: string) => void;
  groupRef: (el: HTMLDivElement | null) => void;
  /** The trade's model name, so its prefix is dropped from its setups (P2-5). */
  model?: string;
}) {
  const id = useId();
  const move = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
  };
  return (
    <div className="flex flex-col gap-1.5">
      <p id={id} className="type-label text-muted-foreground">
        {category.label}
        {category.required ? " · needed" : ""}
        {category.pickOne ? " · pick one" : ""}
      </p>
      <div ref={groupRef} role={category.pickOne ? "radiogroup" : "group"} aria-labelledby={id} onKeyDown={move} className="flex scroll-mb-40 flex-wrap gap-1.5">
        {category.tags.map((t, idx) => {
          const on = chosen.includes(t.id);
          const hasAnyPicked = category.tags.some((x) => chosen.includes(x.id));
          const by = auto.get(t.id);
          return (
            <button
              key={t.id}
              type="button"
              role={category.pickOne ? "radio" : "checkbox"}
              aria-checked={on}
              tabIndex={category.pickOne ? (on || (!hasAnyPicked && idx === 0) ? 0 : -1) : undefined}
              onClick={() => !by && onToggle(t.id)}
              aria-describedby={by ? `${id}-${t.id}-by` : undefined}
              className={cn(
                "type-label inline-flex h-7 items-center gap-1 rounded-sm px-2 transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10 max-sm:px-3",
                on
                  ? category.kind === "mistakes"
                    ? "chip-warn font-medium"
                    : "chip-on"
                  : "chip-off",
              )}
            >
              {on ? <Check aria-hidden strokeWidth={2.5} className="size-3" /> : null}
              {tagLabel(t.value, model)}
              {by ? (
                <span id={`${id}-${t.id}-by`} className="type-micro text-muted-foreground">
                  · {by === RISK_CAP_TAG_SOURCE ? "added: risk above the cap" : "added by a missed rule"}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The screenshot: pasted (Ctrl+V), dropped, or chosen from the device, held in this tab only. Storage comes in Phase 4. */
function Screenshot({ veiled = false, allowPicker = false }: { veiled?: boolean; allowPicker?: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  if (!veiled && expanded) setExpanded(false);
  const isVeiled = veiled && !expanded;
  const take = useCallback((file: File | undefined | null) => {
    if (!file || !file.type.startsWith("image/")) return;
    setSrc((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(file);
    });
  }, []);
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => take([...(e.clipboardData?.files ?? [])][0]);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [take]);
  const picker = allowPicker ? (
    <input
      ref={fileInput}
      type="file"
      accept="image/png,image/jpeg,image/webp"
      aria-label="Choose a screenshot image"
      className="sr-only"
      onChange={(e) => {
        take(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  ) : null;
  if (isVeiled) {
    return (
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          take(e.dataTransfer.files[0]);
        }}
        className="card-surface flex min-h-11 items-center justify-between gap-2 px-3 py-2"
      >
        {picker}
        <div className="flex min-w-0 items-center gap-2">
          <EyeOff aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
          <p className="type-label text-foreground">
            {src ? "Screenshots hidden (1)" : "Screenshots hidden"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {allowPicker ? (
            <Button type="button" variant="ghost" size="sm" className="max-sm:min-h-10" onClick={() => fileInput.current?.click()}>
              Add
            </Button>
          ) : null}
          <Button type="button" variant="outline" size="sm" className="max-sm:min-h-10" onClick={() => setExpanded(true)}>
            Show
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        take(e.dataTransfer.files[0]);
      }}
      // Empty, it is one line, so it doesn't push the trade's numbers down (V1.1 P0-6).
      className={cn(
        "relative flex w-full items-center justify-center overflow-hidden rounded-lg border border-dashed border-input text-center",
        src ? "aspect-video max-h-[40vh] flex-col" : allowPicker ? "min-h-12 gap-2 px-3" : "h-12 gap-2 px-3",
      )}
    >
      {picker}
      {veiled ? (
        <Button type="button" variant="ghost" size="sm" className="absolute top-1.5 right-1.5 z-10 bg-surface/90 max-sm:min-h-10" onClick={() => setExpanded(false)}>
          Hide
        </Button>
      ) : null}
      {src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL, never optimised */}
          <img src={src} alt="Your screenshot of this trade" className="h-full w-full object-contain" />
          {allowPicker ? (
            <Button type="button" variant="ghost" size="sm" className="absolute bottom-1.5 right-1.5 z-10 bg-surface/90 max-sm:min-h-10" onClick={() => fileInput.current?.click()}>
              Replace
            </Button>
          ) : null}
        </>
      ) : allowPicker ? (
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="type-label flex min-h-12 w-full items-center justify-center gap-2 rounded-lg px-2 py-2 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ImageUp aria-hidden strokeWidth={1.5} className="size-4 shrink-0 text-muted-foreground" />
          <span>Add, paste, or drop a screenshot</span>
        </button>
      ) : (
        <>
          <ImageUp aria-hidden strokeWidth={1.5} className="size-4 text-muted-foreground" />
          <p className="type-label">Paste or drop a screenshot</p>
        </>
      )}
    </div>
  );
}

/** "What's saved": the snapshot as readable rows, so later rule edits never change this grade (Q-D). */
function SnapshotPreview({
  snapshot,
  hiddenActive = false,
  projectedScore,
  projectedVerdict,
}: {
  snapshot: GradeSnapshot;
  hiddenActive?: boolean;
  projectedScore?: GradeScore | null;
  projectedVerdict?: Verdict;
}) {
  const shownVerdict = hiddenActive && projectedVerdict ? projectedVerdict : snapshot.verdict;
  const shownScore = hiddenActive && projectedScore ? projectedScore : snapshot.score;
  return (
    <details className="card-surface p-4">
      <summary className="type-label cursor-pointer text-muted-foreground">What&apos;s saved with this grade</summary>
      <div className="mt-3 flex flex-col gap-3">
        <p className="type-label text-muted-foreground">
          {snapshot.model.name} as it stands now · {verdictLabel(shownVerdict, shownScore)} · {shownScore.passed} of {shownScore.total}
          {hiddenActive ? " · Results hidden · shown on reveal or save" : snapshot.r !== null ? ` · ${formatR(snapshot.r)}` : ""}
          {snapshot.riskPct !== null ? ` · risk ${riskPctText(snapshot.riskPct, snapshot.riskCapPct)}` : ""}
          {snapshot.riskCapPct !== null ? ` · risk cap ${snapshot.riskCapPct}%` : ""}. Editing the model later never changes it.
        </p>
        {snapshot.groups.map((g) => (
          <div key={g.id} className="flex flex-col gap-1">
            <p className="type-label font-medium">{g.title}</p>
            <ul className="flex flex-col gap-0.5">
              {g.rules.map((r) => {
                const deferred = hiddenActive && isOutcomeScopedRule(r);
                const statusText = deferred
                  ? "After reveal"
                  : r.result === "undecided"
                    ? "To grade"
                    : r.result === "na"
                      ? "N/A"
                      : RESULT_LABEL[r.result];
                return (
                  <li key={r.id} className="type-label flex gap-2 text-muted-foreground">
                    <span className="w-24 shrink-0 text-foreground">{statusText}</span>
                    <span>
                      {r.text}
                      {!deferred && r.reason ? ` — ${r.reason}` : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

/** `onSaved`: the session's grading drawer (V1.2 P1) closes after Save, instead of going on through the queue. */
/**
 * Where Enter keeps its own meaning inside the grading panel: links, the conflict choice, a fold
 * (`summary`) and any ordinary button (Discard draft, Undo, Reveal result, Next unanswered rule…).
 * Only the picking controls (rules, tags, emotions, stars, the Discretionary switch: `role="radio"` / `"checkbox"` / `"switch"`),
 * fields, a button that is marked done ("Marked") and the panel itself turn Enter into Save (premium plan N2, 17 Dec 2026).
 */
export const ENTER_ACTIVATES = 'textarea, [data-own-enter], a[href], [role="link"], summary, button:not([role="radio"]):not([role="checkbox"]):not([role="switch"]):not([aria-disabled="true"])';

export function GradePanel({
  slug,
  preset,
  onSaved,
  onHiddenChange,
}: {
  slug: string;
  preset?: GradePreset;
  onSaved?: (verdict: string) => void;
  onHiddenChange?: (hidden: boolean) => void;
}) {
  const router = useRouter();
  const { src, useGrading, allowHideResults = false, allowResumableDrafts = false, debrief } = useGradingContext();
  const tagValue = useMemo(() => tagValueIn(src.library), [src.library]);
  const viewMode = useViewMode((s) => s.mode);
  const draft = useGrading((s) => s.drafts[slug]) ?? useGrading.getState().draft(slug);
  const saved = useGrading((s) => s.saved);
  const storeHideResults = useGrading((s) => s.hideResults);
  const hideResults = allowHideResults && storeHideResults;
  const isRevealed = useGrading((s) => !!s.revealed[slug]);
  const lastSavedBanner = useGrading((s) => s.lastSavedBanner);
  const hiddenActive = hideResults && !isRevealed;
  const shortcutItems = useMemo(
    () => (allowHideResults ? GRADE_KEYS : GRADE_KEYS.filter(([k]) => k !== "H" && k !== "V")),
    [allowHideResults],
  );
  const canUndo = useGrading((s) => (s.undo[slug]?.length ?? 0) > 0);
  // One trade on its own (a session's drawer, or its grade page): Save closes or returns, so there is no "next".
  const saveLabel = onSaved || src.returnPath ? "Save" : "Save & next";
  const hasDraft = useGrading((s) => slug in s.drafts);
  const hasConflict = useGrading((s) => allowResumableDrafts && slug in s.conflicts);
  const online = useOnlineStatus(allowResumableDrafts);
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const store = useGrading.getState;
  // Design refresh Phase 4: reached by a save just now, this trade slides in; Save stamps the verdict.
  // In a session's drawer (onSaved) the drawer's own motion is enough: no slide.
  const [arrived] = useState(() => !onSaved && savedJustNow());
  const [stamp, setStamp] = useState(0);
  const reducedMotion = useReducedMotion();
  // Canonical grading view ALWAYS uses the real trade outcome; hidden projection controls Phase 1 presentation.
  const v = useMemo(() => gradeView(src, slug, draft), [src, slug, draft]);
  const proj = useMemo(() => projectHiddenGrade(v, draft, src, hiddenActive), [v, draft, src, hiddenActive]);
  const verdictText = verdictLabel(proj.verdict, proj.score);
  const t = v.trade;
  // Keep the session beneath the drawer in sync before paint, including Hide again.
  useLayoutEffect(() => {
    onHiddenChange?.(hiddenActive);
  }, [hiddenActive, onHiddenChange]);
  // Money in the trade's own currency, hidden in privacy.
  const money = (value: number, options?: { signed?: boolean }) => (viewMode === "privacy" ? MASK : formatMoney(value, t.moneySymbol, options));
  const [current, setCurrent] = useState(0);
  /** A refusal to save, shown beside the button; `said` is for screen readers only. */
  const [problem, setProblem] = useState("");
  const [said, setSaid] = useState("");
  /** Cleared first, so the same message is announced again. */
  const say = (m: string) => {
    setSaid("");
    requestAnimationFrame(() => setSaid(m));
  };
  const root = useRef<HTMLDivElement>(null);
  const tradeCardHeadingRef = useRef<HTMLHeadingElement>(null);
  const ruleRadioRefs = useRef(new Map<string, HTMLButtonElement>());
  const reasonInputs = useRef(new Map<string, HTMLInputElement>());
  const chipGroups = useRef(new Map<string, HTMLDivElement>());
  const emotionGroup = useRef<HTMLDivElement>(null);
  const starsGroup = useRef<HTMLDivElement>(null);
  // The rail's copies (from lg). A key or a save problem goes to the copy on screen: the rail's
  // when it shows, else the right column's (V1.1 quick picks, ui-reviewer).
  const quickGroups = useRef(new Map<string, HTMLDivElement>());
  const quickEmotion = useRef<HTMLDivElement | null>(null);
  const quickStars = useRef<HTMLDivElement | null>(null);
  // Kept in the draft (0036), so it saves with the grade, survives a reload and starts from the saved grade.
  const executionStars = draft.executionStars ?? null;
  const setExecutionStars = (stars: number | null) => store().change(slug, (d) => ({ ...d, executionStars: stars }));
  const shown = (el: HTMLElement | null | undefined) => (el && el.offsetParent !== null ? el : null);
  const tagGroup = (id: string) => shown(quickGroups.current.get(id)) ?? chipGroups.current.get(id);
  const groups = v.model ? activeGroups(v.model) : [];
  // Only the number shortcuts stop at nine. Navigation and folding use the projected visible rules.
  const applicable = proj.visibleRulesByGroup;
  const deferredCounts = proj.deferredCountsByGroup;
  const navigable = applicable.map((rules, i) => (rules.length ? i : -1)).filter((i) => i >= 0);
  const cur = navigable.includes(current) ? current : (navigable[0] ?? 0);
  const stopInput = useRef<HTMLInputElement>(null);
  const modelGroup = useRef<HTMLDivElement>(null);
  const categories = useMemo(() => (v.model ? tagsForTrade(src.library, v.model.id) : []), [v.model, src.library]);
  const auto = useMemo(() => new Map(proj.autoTags.map((a) => [a.id, a.rule])), [proj.autoTags]);
  // Discretionary is the toggle (Q101), so its old tag category isn't offered here.
  const offered = categories.filter((c) => c.id !== "discretion");
  const onTrade = (c: LibraryCategory) => c.tags.some((x) => proj.tagIds.includes(x.id));
  const mainCategories = offered.filter((c) => c.required || onTrade(c));
  const moreCategories = offered.filter((c) => !mainCategories.includes(c));
  // The rail's quick picks (V1.1, Ikram 5 Dec): the needed tag rows, always shown while grading so a
  // pick never moves the next row under the pointer. The same tags stay in the Tags card.
  const quickCategories = offered.filter((c) => c.required && c.kind !== "mistakes");
  // The needed picks still empty (P2-10's chip on a phone).
  const neededLeft = quickCategories.filter((c) => !c.tags.some((x) => proj.tagIds.includes(x.id)));
  const [moreOpen, setMoreOpen] = useState(false);
  // UI upgrade PR 3: a section with every rule met folds to one line. Only a section that was already
  // all met when it first showed folds by itself (re-grading); one you work through stays open, so it
  // never folds under the pointer or takes focus with it. Fold / Show rules set it either way.
  const [keysOpen, setKeysOpen] = useState(false);
  const [foldSet, setFoldSet] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const [worked, setWorked] = useState<ReadonlySet<string>>(() => new Set());
  // Kept up while rendering (React's "adjust state on render" pattern), so a section is marked worked
  // before the render that would fold it.
  const workedNow = groups
    .filter((g, i) => {
      const k = applicable[i]!;
      return k.length > 0 && !k.every((r) => draft.results[r.id] === "met") && !worked.has(g.id);
    })
    .map((g) => g.id);
  if (workedNow.length) setWorked(new Set([...worked, ...workedNow]));
  /** The stop while it is being typed; it counts once you press Enter or leave the field. */
  const [stopTyping, setStopTyping] = useState<string | null>(null);
  const stopTypingRef = useRef<string | null>(null);
  const commitStop = () => {
    if (stopTyping === null) return;
    const text = stopTyping;
    setStopTyping(null);
    stopTypingRef.current = null;
    if (text !== draft.stopText) {
      setResumeDismissed(true);
      store().change(slug, (d) => withFreshAuto(src, slug, d, { ...d, stopText: text }, { hidden: hiddenActive }));
    }
  };
  const moreRef = useRef<HTMLDetailsElement>(null);
  // The queue's bar: not in a session's drawer, nor for a trade that returns to its own page.
  const inQueue = !onSaved && !src.returnPath;
  const starting = startingModel(src, slug, saved);
  const modelSource = starting.id === draft.modelId ? starting.source : "picked";

  // Opening the trade starts the lab timer, and a state route applies its sample once.
  useEffect(() => {
    // Rehydrate persisted drafts before `open()` writes to Zustand (which would otherwise flush empty drafts to localStorage).
    if (useGrading.persist && !useGrading.persist.hasHydrated?.()) {
      void useGrading.persist.rehydrate();
    }
    store().open(slug, clock());
    if (preset && !(slug in store().drafts)) store().change(slug, (d) => applyPreset(src, slug, d, preset));
    root.current?.focus({ preventScroll: true });
  }, [slug, preset, store, src, useGrading]);

  // Flush an unblurred stop input before reload or navigation so interrupted mobile edits are never lost.
  useEffect(() => {
    if (!allowResumableDrafts) return;
    const flushStop = () => {
      const pending = stopTypingRef.current;
      if (pending === null) return;
      const currentDraft = store().draft(slug);
      if (pending !== currentDraft.stopText) {
        store().change(slug, (d) => withFreshAuto(src, slug, d, { ...d, stopText: pending }, { hidden: hiddenActive }));
      }
    };
    window.addEventListener("pagehide", flushStop);
    return () => {
      window.removeEventListener("pagehide", flushStop);
      flushStop();
    };
  }, [allowResumableDrafts, slug, store, src, hiddenActive]);

  // Straight away, so a key pressed right after a pick goes to the panel, not the chip.
  const backToPanel = () => root.current?.focus({ preventScroll: true });
  const unanswered = applicable.flat().filter((r) => draft.results[r.id] === undefined);
  const restBlank = unanswered.length;
  const nextRule = useRef<HTMLButtonElement>(null);
  const focusNextRule = () => {
    const button = nextRule.current;
    if (!button) return;
    // Focus makes this section current. Centre the whole rule after the previous section can fold.
    button.focus({ preventScroll: true });
    requestAnimationFrame(() => button.closest("li")?.scrollIntoView({ block: "center" }));
  };
  // A Save click right after a mark is a double-click, not a decision to save (ux-review, V1.1 P0-6).
  const markedAt = useRef(Number.NEGATIVE_INFINITY);
  /** `at` is the click's event time; a key press has none (no double-click to guard). */
  const markRest = (at?: number) => {
    if (restBlank === 0) return;
    markedAt.current = at ?? Number.NEGATIVE_INFINITY;
    store().markAllMet(slug);
    say("Every rule left to grade marked met. Ctrl+Z to undo.");
  };

  // Any other pick after a mark means the next click is a decision, not the mark's second click.
  const acted = () => {
    setResumeDismissed(true);
    markedAt.current = Number.NEGATIVE_INFINITY;
  };

  const set = (rule: ModelRule, result: RuleResult) => {
    acted();
    store().change(slug, (d) => ({ ...d, results: { ...d.results, [rule.id]: result } }));
    if (result === "missed" && rule.kind === "hard") requestAnimationFrame(() => reasonInputs.current.get(rule.id)?.focus());
  };

  const toggleTag = (category: LibraryCategory, pickedId: string, keepFocus = false) => {
    acted();
    const tag = category.tags.find((x) => x.id === pickedId);
    if (tag) say(`${category.label}: ${tagLabel(tag.value, v.model?.name)}${draft.tagIds.includes(pickedId) && !(category.pickOne && category.required) ? " removed" : ""}.`);
    store().change(slug, (d) => {
      const has = d.tagIds.includes(pickedId);
      const others = category.pickOne ? d.tagIds.filter((x) => !category.tags.some((ct) => ct.id === x)) : d.tagIds.filter((x) => x !== pickedId);
      if (has && category.pickOne && category.required) return d;
      return { ...d, tagIds: has ? others : [...others, pickedId] };
    });
    // A pick-one choice is made in one key press: focus goes back to the panel.
    if (category.pickOne && !keepFocus) backToPanel();
  };

  const [saving, setSaving] = useState(false);
  /** A refusal from the server (or no answer): shown beside Save; on a conflict, Reload. */
  const [serverError, setServerError] = useState<{ message: string; conflict: boolean } | null>(null);
  // In the drawer, an Enter that saved the row can arrive here too: no Save in the panel's first moment.
  const ready = useRef(false);
  useEffect(() => {
    const t = window.setTimeout(() => (ready.current = true), 400);
    return () => window.clearTimeout(t);
  }, []);
  const toggleHideResults = (on: boolean) => {
    acted();
    setProblem("");
    store().setHideResults(on);
    writeHideResultsPreference(on);
    say(on ? "Results hidden. Net R, money and outcome colours stay hidden until you reveal or save." : "Results shown.");
  };

  const revealTrade = () => {
    if (!hiddenActive) return;
    acted();
    setProblem("");
    store().reveal(slug);
    const nextDraft = store().draft(slug);
    const nextView = gradeView(src, slug, nextDraft);
    const unlocked = matchingOutcomeScopedRules(nextView.model, nextView.outcome, nextDraft.results);
    const rPart = nextView.r.kind === "ok" ? formatR(nextView.r.r) : "no R yet";
    const netPart = viewMode === "privacy" ? "money hidden" : formatMoney(t.net, t.moneySymbol, { signed: true });
    let extra = "";
    if (proj.hasOutcomeRules) {
      if (unlocked.length > 0) {
        extra = ` ${unlocked.length} ${unlocked.length === 1 ? "result-dependent rule" : "result-dependent rules"} unlocked.`;
      } else if (nextView.outcome) {
        const outcomeWord = nextView.outcome === "winner" ? "win" : nextView.outcome === "loser" ? "loss" : "breakeven";
        extra = ` No result-dependent rules apply to this ${outcomeWord}.${nextView.problems.length === 0 ? " Ready to save." : ""}`;
      }
    }
    say(`Result revealed: ${rPart}, ${netPart}.${extra}`);
    requestAnimationFrame(() => {
      if (unlocked.length > 0) {
        const targetRule = unlocked.find((r) => nextDraft.results[r.id] === undefined) ?? unlocked[0]!;
        const btn = ruleRadioRefs.current.get(targetRule.id);
        if (btn) {
          btn.focus({ preventScroll: true });
          btn.closest("li")?.scrollIntoView({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
          return;
        }
      }
      tradeCardHeadingRef.current?.focus({ preventScroll: true });
    });
  };

  const saveAndNext = async (at?: number) => {
    if (saving || hasConflict || (at !== undefined && at - markedAt.current < 400)) return;
    if (onSaved && !ready.current) return;
    setServerError(null);
    // Read latest draft synchronously in case `commitStop()` just ran on Enter.
    const latestDraft = store().draft(slug);
    const latestView = gradeView(src, slug, latestDraft);
    const latestProj = projectHiddenGrade(latestView, latestDraft, src, hiddenActive);
    if (hiddenActive && latestProj.hasOutcomeRules) {
      if (latestProj.needsRevealToFinish) {
        revealTrade();
        return;
      }
      const first = latestProj.problems[0]!;
      setProblem(first);
      goTo(first);
      return;
    }
    const prepared = store().prepare(slug, clock());
    if (prepared.problems.length || !prepared.grade) {
      const first = prepared.problems[0]!;
      setProblem(first);
      goTo(first);
      return;
    }
    let newRev: number | undefined;
    if (src.persist) {
      setSaving(true);
      try {
        const res = await src.persist(slug, {
          trade: t,
          view: prepared.view,
          draft: prepared.draft,
          snapshot: prepared.grade.snapshot,
          seconds: prepared.grade.seconds,
          rev: store().revs[slug] ?? t.rev,
        });
        if (!res.ok) {
          setServerError({ message: res.message, conflict: res.conflict ?? false });
          say(res.message);
          return;
        }
        newRev = res.rev;
      } catch {
        const message = "Couldn't reach the server. Your draft is kept in this browser; try again.";
        setServerError({ message, conflict: false });
        say(message);
        return;
      } finally {
        setSaving(false);
      }
    }
    // Saved (on the server, when there is one): the verdict stamps before the panel moves on
    // (design refresh Phase 4). The grade joins the session after it, since the queue home swaps to
    // the next trade on commit. Save stays busy meanwhile, so it can't save twice.
    if (!reducedMotion) {
      setStamp((n) => n + 1);
      setSaving(true);
      await new Promise((done) => window.setTimeout(done, STAMP_MS));
      setSaving(false);
    }
    if (!onSaved) markSaved(slug);
    const finalVerdictText = verdictLabel(prepared.view.verdict, prepared.view.score);
    const savedLabel =
      prepared.view.verdict === "ok" && prepared.view.score
        ? `${finalVerdictText} · ${prepared.view.score.passed}/${prepared.view.score.total}`
        : finalVerdictText;
    if (hideResults && !onSaved && !src.returnPath) {
      store().setLastSavedBanner({
        slug,
        dateLabel: t.chipLabel,
        rText: prepared.view.r.kind === "ok" ? formatR(prepared.view.r.r) : null,
        verdictText: savedLabel,
      });
    }
    store().commit(slug, prepared.grade, newRev);
    say(`Saved. ${savedLabel}.`);
    if (onSaved) return onSaved(savedLabel);
    // Opened from a backtest session ("Grade #N"): back to it, not on through the queue.
    if (src.returnPath) return router.push(src.returnPath as Route);
    const next = nextInQueue(store().queue, store().saved, slug);
    router.push((next ? `${src.basePath}/${next}` : `${src.basePath}/done`) as Route);
  };

  /** Focus and show what a save refusal names: the reason, the stop, a needed tag, or the rules left. */
  const goTo = (p: string) => {
    const focus = (el: HTMLElement | null | undefined) => {
      el?.scrollIntoView({ block: "center" });
      el?.focus({ preventScroll: true });
    };
    if (p.startsWith("Give a reason")) {
      const rule = applicable.flat().find((r) => r.kind === "hard" && draft.results[r.id] === "missed" && !(draft.reasons[r.id] ?? "").trim());
      return focus(rule ? reasonInputs.current.get(rule.id) : null);
    }
    if (p.startsWith("Set the stop")) return focus(stopInput.current);
    const needed = offered.find((c) => p.startsWith(`${c.label}:`));
    if (needed) return focus(tagGroup(needed.id)?.querySelector<HTMLButtonElement>("button"));
    if (/still to grade/.test(p)) focusNextRule();
  };

  // The current group stays in view, clear of the sticky footer, and is announced.
  const currentId = groups[cur]?.id;
  // Not on load: on a phone the first group would push the trade's facts out of view (V1.1 P0-8).
  const loaded = useRef(false);
  useEffect(() => {
    if (!currentId) return;
    if (!loaded.current) {
      loaded.current = true;
      return;
    }
    const section = document.getElementById(`group-${currentId}`)?.closest("section");
    if (!section?.contains(document.activeElement)) section?.scrollIntoView({ block: "nearest" });
  }, [currentId]);

  // The keyboard path (GRADE_KEYS): rules by group, all met, tags, emotion, discretionary, save, and ? shortcut sheet.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKeyRef.current = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        if (isTypingTarget(e.target)) return;
        e.preventDefault();
        if (store().undoLast(slug)) say("Undone.");
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.key === "?") {
        e.preventDefault();
        setKeysOpen((open) => !open);
        return;
      }
      if (keysOpen) return;
      const inside = root.current?.contains(e.target as Node) || e.target === document.body;
      if (!inside) return;
      // Caps Lock and Shift don't change a shortcut.
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "Escape") {
        backToPanel();
        return;
      }
      // Space activates the focused control. Enter is reserved for Save.
      const onControl = (e.target as HTMLElement).closest?.("button, a, [role=radio], [role=checkbox]");
      if (k === " " && onControl) return;
      if (k === "ArrowDown" || k === "j" || k === "ArrowUp" || k === "k") {
        e.preventDefault();
        const at = navigable.indexOf(cur);
        const next = navigable[Math.min(Math.max(at + (k === "ArrowDown" || k === "j" ? 1 : -1), 0), navigable.length - 1)];
        if (next === undefined) return;
        setCurrent(next);
        say(`${groups[next]!.title}: keys 1 to ${Math.min(applicable[next]?.length ?? 0, 9)}.`);
        return;
      }
      if (/^[1-9]$/.test(k)) {
        const rule = (applicable[cur] ?? []).slice(0, 9)[Number(k) - 1];
        if (rule) {
          e.preventDefault();
          store().cycle(slug, rule);
          const now = store().draft(slug).results[rule.id];
          say(`Rule ${k}, ${now ? RESULT_LABEL[now] : "to grade"}.`);
          if (now === "missed" && rule.kind === "hard") requestAnimationFrame(() => reasonInputs.current.get(rule.id)?.focus());
        }
        return;
      }
      if (k === "g") {
        e.preventDefault();
        const buttons = modelGroup.current?.querySelectorAll<HTMLButtonElement>("button");
        return ([...(buttons ?? [])].find((b) => b.getAttribute("aria-checked") === "true") ?? buttons?.[0])?.focus();
      }
      if (k === "h") {
        if (!allowHideResults) return;
        e.preventDefault();
        toggleHideResults(!hideResults);
        return;
      }
      if (k === "v") {
        if (!allowHideResults || !hiddenActive) return;
        e.preventDefault();
        revealTrade();
        return;
      }
      if (k === "t") return stopInput.current ? (e.preventDefault(), stopInput.current.focus()) : undefined;
      if (k === "a") return markRest();
      if (k === "d") {
        store().change(slug, (d) => withFreshAuto(src, slug, d, { ...d, discretionary: !d.discretionary }, { hidden: hiddenActive }));
        return say(draft.discretionary ? "Discretionary off." : "Discretionary on.");
      }
      if (k === "s" || k === "m") {
        e.preventDefault();
        const chosen = proj.tagIds;
        const target =
          k === "m"
            ? offered.find((c) => c.kind === "mistakes")
            : offered.find((c) => c.kind !== "mistakes" && c.required && !c.tags.some((x) => chosen.includes(x.id)));
        if (!target) return say(k === "s" ? "All needed tags are picked." : "No Mistakes tags for this model.");
        if (target && moreCategories.includes(target) && !moreOpen) {
          setMoreOpen(true);
          requestAnimationFrame(() => chipGroups.current.get(target.id)?.querySelector<HTMLButtonElement>("button")?.focus());
          return;
        }
        const group = target ? tagGroup(target.id) : undefined;
        group?.querySelector<HTMLButtonElement>("button")?.focus();
        return;
      }
      if (k === "e") return (e.preventDefault(), (shown(quickEmotion.current) ?? emotionGroup.current)?.querySelector<HTMLButtonElement>("button")?.focus());
      if (k === "r") return (e.preventDefault(), (shown(quickStars.current) ?? starsGroup.current)?.querySelector<HTMLButtonElement>("button")?.focus());
      // The panel handles Enter during capture. Only fall back when no control has focus.
      if (k === "Enter" && e.target === document.body) return (e.preventDefault(), saveAndNext());
    };
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  // Only once the result is known: nothing is assumed for a trade with no R.
  const snapshotNow =
    v.model && v.outcome
      ? snapshotOf({ model: v.model, results: draft.results, reasons: draft.reasons, outcome: v.outcome, discretionary: draft.discretionary, gradedAt: "now", riskCapPct: v.capPct, riskPct: v.riskPct, r: v.r.kind === "ok" ? v.r.r : null, tagValue })
      : null;
  const stopSet = t.rResult.kind !== "ok" && v.r.kind === "ok";
  const stopReason =
    t.rResult.kind === "ok" || !draft.stopText.trim()
      ? null
      : !(Number(draft.stopText) > 0)
        ? "Not a price. Type the stop, for example 1.11979."
        : v.r.kind === "invalid-stop"
          ? "That stop is on the profit side or at entry."
          : null;
  // Net takes the colour of the result decided on R (Q78: neutral with no R; D1: neutral in privacy or while hidden).
  const netTone = viewMode === "privacy" || hiddenActive ? undefined : v.outcome === "winner" ? "text-laurel" : v.outcome === "loser" ? "text-terracotta" : undefined;
  const primaryLabel = hiddenActive && proj.hasOutcomeRules ? "Reveal to finish" : saveLabel;

  const goToNextDecision = () => {
    if (restBlank > 0) return focusNextRule();
    if (hiddenActive && proj.needsRevealToFinish) return revealTrade();
    if (proj.problems.length > 0) return goTo(proj.problems[0]!);
  };
  const showResumeBanner = allowResumableDrafts && !preset && !hasConflict && !resumeDismissed && hasDraft && hasDraftProgress(draft);

  const nextAction =
    restBlank > 0 ? (
      <Button size="lg" className="max-sm:ml-auto max-sm:min-h-10 sm:w-full" onClick={focusNextRule}>
        Next unanswered rule
      </Button>
    ) : allowResumableDrafts && proj.problems.length > 0 && !hiddenActive ? (
      <Button size="lg" variant="outline" className="max-sm:ml-auto max-sm:min-h-10 sm:w-full" onClick={goToNextDecision}>
        Next decision
      </Button>
    ) : null;
  const actions = (rail: boolean) => (
    <div className="flex flex-wrap items-center gap-2">
      {problem && proj.problems.includes(problem) ? (
        <p className="type-label text-warn" role="alert">
          {problem}
        </p>
      ) : null}
      {serverError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="type-label text-warn">{serverError.message}</p>
          {serverError.conflict ? (
            <Button variant="outline" size="sm" onClick={() => window.location.reload()}>
              Reload
            </Button>
          ) : null}
        </div>
      ) : null}
      {nextAction}
      {/* Keep the bulk action separate from Save, including after the last answer. */}
      <Button
        variant="ghost"
        size={rail ? "default" : "lg"}
        className="w-40 shrink-0 aria-disabled:cursor-default aria-disabled:text-muted-foreground"
        aria-disabled={restBlank === 0 ? true : undefined}
        aria-keyshortcuts="a"
        onClick={(e) => markRest(e.timeStamp)}
      >
        <Check aria-hidden strokeWidth={1.5} className="size-4" /> {restBlank ? `Mark all ${restBlank} met` : "All marked"}
      </Button>
      <Button
        variant={restBlank > 0 ? "secondary" : "default"}
        onClick={(e) => saveAndNext(e.timeStamp)}
        size="lg"
        aria-keyshortcuts="Enter"
        className={rail ? "flex-1" : undefined}
        disabled={saving || hasConflict}
        aria-busy={saving || undefined}
      >
        {saving ? (
          "Saving…"
        ) : (
          primaryLabel
        )}
      </Button>
    </div>
  );
  // The score, verdict, problems and Save: in the left rail from lg, in the bottom bar below it.
  const scoreBlock = (rail: boolean) => (
    <>
      <div className={cn("flex flex-wrap items-center", rail ? "gap-3" : "gap-4")}>
        <ScoreRing score={proj.score} verdict={proj.verdict} className={rail ? "size-16" : "size-[72px]"} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn("flex flex-wrap gap-x-3 gap-y-1", rail ? "flex-col" : "items-center")}>
            <span className="type-kpi tabular-nums">{proj.score && proj.score.total ? `${proj.score.passed}/${proj.score.total}` : "—"}</span>
            {/* The verdict and A+ share a line, so A+ appearing never pushes the rail down (ux-review). */}
            <span className="inline-flex flex-wrap items-center gap-x-3">
              <span key={stamp} className={cn(rail ? "type-section-title" : "type-kpi", stamp > 0 && "verdict-stamp", proj.verdict === "rule-break" ? "text-crimson" : proj.verdict === "discretionary" ? "text-moonlight" : proj.verdict === "open" && "text-muted-foreground")}>
                {verdictText}
              </span>
              {/* A textbook trade earns the laurel (Ikram, 11 Dec 2026: no letters); the verdict already says a rule break. */}
              {proj.letter === "A+" ? <GradeMark letter="A+" size="md" /> : null}
            </span>
          </p>
          <p className="type-label text-muted-foreground tabular-nums">
            {scoreText(proj.score)}
            {proj.scoreSoFar ? " so far" : ""}
            {proj.problems.length ? "" : " · ready to save"}
          </p>
          {/* In the rail the line keeps its height when the last problem goes, so Save doesn't move under the pointer. */}
          {proj.problems.length && !(problem && proj.problems.includes(problem)) ? (
            <p className="type-label text-warn">{/to save|reveal/i.test(proj.problems[0]!) ? proj.problems[0] : `To save: ${proj.problems[0]}`}</p>
          ) : rail ? (
            <p aria-hidden className="type-label invisible">
              &nbsp;
            </p>
          ) : null}
        </div>
        {rail ? null : actions(false)}
      </div>
      {rail ? actions(true) : null}
      {Object.keys(saved).length && !onSaved ? (
        <p className={cn("type-label text-muted-foreground", !rail && "mt-1")}>
          <Link href={`${src.basePath}/done` as Route} className="underline underline-offset-4">
            {Object.keys(saved).length} graded this session
          </Link>
        </p>
      ) : null}
    </>
  );

  // With no usable stop, the stop field comes before the quick picks, so the one step this trade needs is in view (ux-review).
  const needsStop = t.rResult.kind !== "ok" && !stopSet;
  const quickPicks = v.model ? (
            <section data-tap-group="chips" aria-labelledby="quick-picks" className="card-surface hidden shrink-0 flex-col gap-3 p-4 lg:flex">
              <h2 id="quick-picks" className="type-card-title">
                Quick picks
              </h2>
              {quickCategories.map((c) => (
                <ChipGroup
                  model={v.model?.name}
                  key={c.id}
                  category={c}
                  chosen={proj.tagIds}
                  auto={auto}
                  onToggle={(id) => toggleTag(c, id)}
                  groupRef={(el) => {
                    if (el) quickGroups.current.set(c.id, el);
                    else quickGroups.current.delete(c.id);
                  }}
                />
              ))}
              <EmotionPicks
                chosen={draft.emotion}
                groupRef={(el) => {
                  quickEmotion.current = el;
                }}
                onPick={(em) => {
                  acted();
                  store().change(slug, (d) => ({ ...d, emotion: d.emotion === em ? null : em }));
                  backToPanel();
                }}
              />
              <div className="border-t border-border pt-3">
                <ExecutionStarsPicker
                  value={executionStars}
                  groupRef={quickStars}
                  onChange={(stars) => {
                    acted();
                    setExecutionStars(stars);
                    say(stars === null ? "Execution rating cleared." : `${stars} of 5 stars, your execution rating.`);
                  }}
                  onEscape={backToPanel}
                />
              </div>
            </section>
          ) : null;
  return (
    <div
      ref={root}
      tabIndex={-1}
      data-local-keys
      aria-labelledby="grade-title"
      className={cn("flex flex-col gap-5 outline-none", arrived && "grade-arrive")}
      onKeyDownCapture={(e) => {
        // Catch Enter before a focused rule, chip or star can turn it into a selection (Ikram, #191: Enter saves).
        if (e.key !== "Enter" || keysOpen || e.nativeEvent.isComposing || !e.currentTarget.contains(e.target as Node)) return;
        // A held Enter never repeats a click (Save & next, Mark all met) or a save.
        if (e.repeat) return (e.preventDefault(), e.stopPropagation());
        if (e.target instanceof Element && e.target.closest(ENTER_ACTIVATES)) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.target === stopInput.current) commitStop();
        void saveAndNext();
      }}
    >
      <div className={inQueue ? QUEUE_BAR : "flex flex-wrap items-end justify-between gap-3"}>
        {inQueue ? <QueueArrows current={slug} /> : null}
        <div className={cn("flex min-w-0 flex-col", inQueue ? "gap-0.5 max-sm:order-2 max-sm:w-full" : "gap-1")}>
          {onSaved || inQueue ? null : <p className="type-label text-muted-foreground">Grade trades</p>}
          <h1 id="grade-title" className={inQueue ? "type-section-title" : "type-page-title"}>
            {t.dateLabel} · {pairLabel(t.pair)} {t.direction.toLowerCase()}
          </h1>
          {t.previous ? (
            <p className="type-label text-muted-foreground">
              Graded on {t.previous.gradedOn}. Saving replaces that grade.
              {t.previous.changedSince ? " The trade changed since (new closes, or an edit): check the rules that depend on its result." : ""}
            </p>
          ) : null}
          {inQueue ? <QueuePosition current={slug} /> : null}
        </div>
        {/* On a phone the list's button joins the arrows on the first row. */}
        <div className={inQueue ? "flex items-center gap-2 max-sm:contents sm:ml-auto" : "contents"}>
        <div className={cn("flex flex-wrap items-center gap-2", inQueue && "max-sm:order-3")}>
          {allowHideResults ? (
            <label htmlFor="hide-results" className="type-label inline-flex cursor-pointer items-center gap-2 rounded-sm px-1 py-1 max-sm:min-h-10">
              <Switch
                id="hide-results"
                aria-label="Hide results"
                aria-keyshortcuts="h"
                checked={hideResults}
                onCheckedChange={toggleHideResults}
              />
              Hide results
            </label>
          ) : null}
          {src.persist && hasDraft && !hasConflict ? (
            <Button
              variant="ghost"
              onClick={() => {
                store().discard(slug);
                say("Draft discarded.");
              }}
            >
              Discard draft
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => (store().undoLast(slug) ? say("Undone.") : null)} disabled={!canUndo}>
            <Undo2 aria-hidden strokeWidth={1.5} />
            Undo
          </Button>
        </div>
        {inQueue ? <QueueMenu current={slug} className="max-sm:order-1 max-sm:ml-auto" /> : null}
        </div>
      </div>
      {hideResults && lastSavedBanner && lastSavedBanner.slug !== slug ? (
        <div role="status" className="type-label flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-raised/60 px-3 py-2 text-muted-foreground">
          <span className="tabular-nums">
            Saved {lastSavedBanner.dateLabel}
            {lastSavedBanner.rText ? ` · ${lastSavedBanner.rText}` : ""}
            {` · ${lastSavedBanner.verdictText}`}
          </span>
          <button
            type="button"
            onClick={() => store().setLastSavedBanner(null)}
            className="type-micro text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Dismiss
          </button>
        </div>
      ) : null}
      <DraftConflictNote slug={slug} hiddenActive={hiddenActive} />
      {allowResumableDrafts && !online ? (
        <p role="status" className="type-label flex items-center gap-2 rounded-md border border-border bg-raised/60 px-3 py-2 text-muted-foreground">
          {src.persist ? "Offline — edits stay on this device and sync when you're back online." : "Offline — edits stay in this browser."}
        </p>
      ) : null}
      {showResumeBanner ? (
        <div role="status" className="card-surface flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <p className="type-label min-w-0 text-foreground">
            <span className="font-medium">Resuming draft</span>
            <span className="text-muted-foreground tabular-nums">
              {" · "}
              {restBlank > 0
                ? `${restBlank} ${restBlank === 1 ? "rule" : "rules"} left to grade`
                : hiddenActive && proj.needsRevealToFinish
                  ? "Reveal result to finish"
                  : proj.problems.length > 0
                    ? proj.problems[0]
                    : "Ready to save"}
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {restBlank > 0 || (proj.problems.length > 0 && !hiddenActive) ? (
              <Button type="button" variant="outline" size="sm" className="max-sm:min-h-10" onClick={goToNextDecision}>
                Resume at next decision
              </Button>
            ) : null}
            <Button type="button" variant="ghost" size="sm" className="max-sm:min-h-10" onClick={() => setResumeDismissed(true)}>
              Dismiss
            </Button>
          </div>
        </div>
      ) : null}

      <div
        className={
          src.screenshots || src.attachments
            ? "grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(22rem,1fr)_minmax(0,40rem)] xl:grid-cols-[minmax(22rem,1fr)_minmax(0,46rem)] 2xl:grid-cols-[minmax(24rem,1fr)_minmax(0,52rem)] 3xl:grid-cols-[minmax(0,1fr)_minmax(0,60rem)]"
            : "grid grid-cols-1 items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)] 2xl:grid-cols-[22rem_minmax(0,56rem)]"
        }
      >
        {/* Left: the screenshot and the trade's numbers. */}
        {/* One width for every rail card; never taller than the screen, so its end is always reachable. */}
        <div
          className={cn(
            "flex w-full flex-col gap-4 lg:sticky lg:top-[calc(var(--sticky-top,0px)+1rem)] lg:max-h-[calc(100dvh-var(--sticky-top,0px)-2rem)] lg:max-w-[36rem] lg:overflow-y-auto 2xl:max-w-none [&>*]:shrink-0",
            // Ultrawide: the screenshots take the room beside the score and the trade's numbers.
            (src.screenshots || src.attachments) &&
              "3xl:grid 3xl:max-w-none 3xl:grid-cols-[28rem_minmax(0,1fr)] 3xl:grid-rows-[repeat(4,auto)_1fr] 3xl:items-start [&>*]:3xl:col-start-1",
          )}
        >
          {/* First in the rail, so Save & next stays in view however tall the screenshots get (V1.1 P0-6). */}
          <section aria-label="Score and verdict" className="card-surface hidden shrink-0 flex-col gap-3 p-4 lg:flex">
            {scoreBlock(true)}
          </section>
          {needsStop ? null : quickPicks}
          {src.attachments || src.screenshots ? (
            <div className="min-w-0 3xl:!col-start-2 3xl:row-span-5 3xl:row-start-1">
              {src.attachments ? (allowHideResults ? src.attachments(slug, { veiled: hiddenActive }) : src.attachments(slug)) : <Screenshot veiled={hiddenActive} allowPicker={allowResumableDrafts} />}
            </div>
          ) : null}
          <section aria-label="The trade" className="card-surface @container flex flex-col gap-3 p-4">
            {hideResults ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 ref={tradeCardHeadingRef} tabIndex={-1} className="type-card-title outline-none">
                  The trade
                </h2>
                {hiddenActive ? (
                  <Button type="button" variant="outline" size="sm" aria-keyshortcuts="v" className="max-sm:min-h-10" onClick={revealTrade}>
                    Reveal result
                  </Button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="type-label text-muted-foreground">Result revealed</span>
                    {!proj.hasOutcomeRules ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="max-sm:min-h-10"
                        onClick={() => {
                          acted();
                          store().hideAgain(slug);
                          say("Result hidden again.");
                        }}
                      >
                        Hide again
                      </Button>
                    ) : null}
                  </div>
                )}
              </div>
            ) : null}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 tabular-nums @[21rem]:grid-cols-3">
              {(
                [
                  [
                    "R",
                    hiddenActive ? (
                      <span key="r" className="text-muted-foreground">
                        Hidden
                      </span>
                    ) : v.r.kind === "ok" ? (
                      <RValue key="r" value={v.r} breakevenR={t.breakevenR} />
                    ) : (
                      "—"
                    ),
                  ],
                  [
                    "Net",
                    hiddenActive ? (
                      <span key="n" className="text-muted-foreground">
                        Hidden
                      </span>
                    ) : (
                      <span key="n" className={netTone}>
                        {money(t.net, { signed: true })}
                      </span>
                    ),
                  ],
                  ["Entry", <span key="e" className="font-mono">{formatPrice(t.entry, t.priceDigits ?? (t.pipSize > 0 ? priceDigitsOf(t.pipSize) : 5))}</span>],
                  [
                    "Stop",
                    t.stopField !== null && t.rResult.kind === "ok" ? (
                      <span key="s" className="font-mono">{formatPrice(t.stopField, t.priceDigits ?? (t.pipSize > 0 ? priceDigitsOf(t.pipSize) : 5))}</span>
                    ) : stopSet ? (
                      <span key="s" className="font-mono">{formatPrice(Number(draft.stopText), t.priceDigits ?? (t.pipSize > 0 ? priceDigitsOf(t.pipSize) : 5))}</span>
                    ) : (
                      "—"
                    ),
                  ],
                  ["Target", t.targetField === null ? "—" : <span key="tg" className="font-mono">{formatPrice(t.targetField, t.priceDigits ?? (t.pipSize > 0 ? priceDigitsOf(t.pipSize) : 5))}</span>],
                  [hiddenActive ? "Opened" : "Time", hiddenActive ? t.openTime.slice(0, 5) : `${t.openTime.slice(0, 5)}–${t.closeTime.slice(0, 5)}`],
                  ["Session", t.session ? t.session.replace(/\b\w/g, (c) => c.toUpperCase()) : "—"],
                  ["Window", t.window ? rangeLabel(t.window) : "—"],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex flex-col">
                  <dt className="type-label flex items-center gap-1.5 text-muted-foreground">
                    {label}
                    {label === "Session" ? <InfoTip label="About session and window" text="Session and window come from the open time." /> : null}
                  </dt>
                  <dd className="type-body">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              {t.rResult.kind !== "ok" && !stopSet ? <NoStopFlag reason={t.rResult.kind === "invalid-stop" ? t.rResult.reason : "no-stop"} /> : null}
              {stopSet ? (
                <span className="type-label text-muted-foreground">
                  {hiddenActive ? "Stop set · R hidden until reveal" : "Stop set here; R is now net of costs."}
                </span>
              ) : null}
              {t.excursionIssues.length ? <DataQualityFlag issues={t.excursionIssues} /> : null}
            </div>
            {t.rResult.kind !== "ok" ? (
              <div className="flex flex-col gap-1">
                <label htmlFor="grade-stop" className="type-label text-muted-foreground">
                  Initial stop (needed for R)
                </label>
                <Input
                  ref={stopInput}
                  id="grade-stop"
                  inputMode="decimal"
                  value={stopTyping ?? draft.stopText}
                  onChange={(e) => {
                    // pagehide can arrive before the next effect.
                    stopTypingRef.current = e.target.value;
                    setStopTyping(e.target.value);
                  }}
                  onBlur={commitStop}
                  onKeyDown={(e) => {
                    if (e.key !== "Escape") return;
                    e.preventDefault();
                    e.stopPropagation();
                    commitStop();
                    backToPanel();
                  }}
                  aria-invalid={stopReason ? true : undefined}
                  aria-describedby={stopReason ? "grade-stop-problem" : undefined}
                  className="h-8 scroll-mb-44 font-mono"
                  autoComplete="off"
                />
                {stopReason ? (
                  <span id="grade-stop-problem" className="type-label text-warn">
                    {stopReason}
                  </span>
                ) : !stopSet ? (
                  <span className="type-label text-muted-foreground">
                    {t.rResult.kind === "invalid-stop" && t.rResult.reason === "stop-equals-entry"
                      ? "The stop recorded is at entry. Type the initial stop."
                      : t.rResult.kind === "invalid-stop"
                        ? "The stop recorded is on the profit side. Type the initial stop."
                        : "This trade has no stop. Type the initial stop."}
                  </span>
                ) : null}
              </div>
            ) : null}
          </section>
          {needsStop ? quickPicks : null}
        </div>

        {/* Right: model, rules, tags, emotion. */}
        <div className="flex flex-col gap-4">
          <section data-tap-group="chips" aria-label="Model" className="card-surface flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  ref={modelGroup}
                  role="radiogroup"
                  aria-label="Model"
                  className="flex flex-wrap gap-1.5"
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                    const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]')];
                    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
                    if (i < 0) return;
                    e.preventDefault();
                    buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
                  }}
                >
                  {(t.lockedModelId ? src.models.filter((m) => m.id === t.lockedModelId) : src.models).map((m, idx, arr) => {
                    const checked = draft.modelId === m.id;
                    const anyChecked = arr.some((x) => draft.modelId === x.id);
                    return (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={checked || (!anyChecked && idx === 0) ? 0 : -1}
                      onClick={() => {
                        if (draft.modelId === m.id) return backToPanel();
                        const cleared = Object.keys(draft.results).length > 0 || draft.tagIds.length > 0;
                        store().change(slug, (d) => ({ ...d, modelId: m.id, results: autoResults(src, slug, { ...d, modelId: m.id, results: {} }, { hidden: hiddenActive }), reasons: {}, tagIds: [] }));
                        say(`${m.name}.${cleared ? " Rules and tags cleared: Ctrl+Z to undo." : ""}`);
                        backToPanel();
                      }}
                      className={cn(
                        "type-label h-8 rounded-md px-3 transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10",
                        checked ? "chip-on" : "chip-off",
                      )}
                    >
                      {m.name}
                    </button>
                    );
                  })}
                </div>
                {/* How the model was chosen is in the (i), beside the chips it explains (V1.1 P0-5); outside the radiogroup, so arrows and screen readers keep to the chips. */}
                <InfoTip
                  label="About the model"
                  text={
                    draft.discretionary
                      ? "Graded against the model it partly follows; the verdict reads Discretionary."
                      : t.lockedModelId
                        ? "The session's model: a backtest session's trades are graded on it."
                        : modelSource === "logged"
                          ? "The model you logged before entry. Changing it clears this trade’s rule results and tags (Ctrl+Z undoes it)."
                          : "Changing the model clears this trade’s rule results and tags (Ctrl+Z undoes it)."
                  }
                />
              </div>
              <label className="type-label flex items-center gap-2">
                <Switch aria-label="Discretionary" checked={draft.discretionary} onCheckedChange={(on) => store().change(slug, (d) => withFreshAuto(src, slug, d, { ...d, discretionary: on }, { hidden: hiddenActive }))} />
                Discretionary
              </label>
            </div>
            {!draft.discretionary && !t.lockedModelId && modelSource !== "logged" ? (
              <p className="type-label text-muted-foreground">
                {modelSource === "suggested" ? "Suggested from your last graded trade on this pair and session. Check it." : "Pick the model this trade followed."}
              </p>
            ) : null}
            {v.overCap ? (
              // Q120: a warning, never a block. Crimson is for rule breaks (Q19); a discretionary
              // trade keeps its own verdict (Q101), so its over-cap line stays ochre.
              <p role="status" className={cn("type-label inline-flex items-center gap-1.5", draft.discretionary ? "text-warn" : "text-crimson")}>
                <TriangleAlert aria-hidden strokeWidth={1.5} className="size-3.5" />
                {draft.discretionary
                  ? `Risk ${viewMode === "privacy" ? MASK : riskPctText(v.riskPct!, v.capPct)} is above your ${v.capPct}% discretionary cap. The risk cap never blocks saving.`
                  : `Rule break: risk ${viewMode === "privacy" ? MASK : riskPctText(v.riskPct!, v.capPct)} is above your ${v.capPct}% risk cap. The risk cap never blocks saving.`}
              </p>
            ) : v.capUnchecked ? (
              <p role="status" className="type-label text-muted-foreground">
                Risk % unknown (no balance before this trade), so the {v.capPct}% {draft.discretionary ? "discretionary cap" : "risk cap"} can&apos;t be checked, and
                there&apos;s no A+.
              </p>
            ) : null}
            {v.capTagOutOfScope ? (
              <p role="status" className="type-label text-muted-foreground">
                The Mistakes tag linked to your risk cap doesn&apos;t apply to this trade&apos;s model, so it wasn&apos;t added.
              </p>
            ) : null}
          </section>

          {debrief ? (
            <DebriefCard
              setup={debrief}
              tradeId={slug}
              model={v.model}
              categories={offered}
              rules={applicable.flat()}
              results={draft.results}
              tagIds={proj.tagIds}
              autoTags={auto}
              emotion={draft.emotion}
              privacy={viewMode === "privacy"}
              onMissed={(rule) => {
                acted();
                store().change(slug, (d) => ({ ...d, results: { ...d.results, [rule.id]: "missed" } }));
                say(`${rule.text} Missed.${rule.kind === "hard" ? " It has a reason field in the rules below." : ""}`);
              }}
              onTag={(category, id) => toggleTag(category, id, true)}
              onEmotion={(emotion) => {
                acted();
                store().change(slug, (d) => ({ ...d, emotion: d.emotion === emotion ? null : emotion }));
              }}
            />
          ) : null}

          {groups.map((g, gi) => {
            const keyed = applicable[gi]!;
            const deferred = deferredCounts[gi] ?? 0;
            const hasDeferred = hiddenActive && deferred > 0;
            const isCurrent = gi === cur && keyed.length > 0;
            const blank = keyed.filter((r) => draft.results[r.id] === undefined).length;
            // UI upgrade PR 3 (Ikram, 10 Dec 2026): once every rule is met, a section you aren't in folds to
            // one line ("4 of 4 met"); Show rules opens it again. Info lines fold into the title's (i).
            // A section holding deferred outcome-scoped rules never auto-folds while hidden.
            const allMet = !hasDeferred && keyed.length > 0 && keyed.every((r) => draft.results[r.id] === "met");
            const folded = allMet && !isCurrent && (foldSet.get(g.id) ?? !worked.has(g.id));
            const infos = g.rules.filter((r) => r.kind === "info");
            const tipInfos = infos.length < g.rules.length ? infos : [];
            return (
              <section
                key={g.id}
                aria-labelledby={`group-${g.id}`}
                // Focus on the section's own Fold / Show rules doesn't make it the current section.
                onFocus={(e) => keyed.length && !(e.target as HTMLElement).closest("[data-fold]") && setCurrent(gi)}
                className={cn("card-surface flex scroll-mb-32 flex-col gap-1 p-4", isCurrent && "shadow-[inset_3px_0_0_var(--color-foreground)]")}
              >
                <div className="flex min-h-7 flex-wrap items-center justify-between gap-2">
                  <h2 id={`group-${g.id}`} className="type-card-title flex items-center gap-1.5">
                    {g.title}
                    {tipInfos.length ? <InfoTip label={`About ${g.title}`} text={tipInfos.map((r) => r.text).join(" ")} /> : null}
                    {folded ? <span className="type-label font-normal text-muted-foreground tabular-nums">· {keyed.length} of {keyed.length} met</span> : null}
                  </h2>
                  <span className="flex items-center gap-2">
                    {allMet && !isCurrent ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 font-normal"
                        data-fold
                        aria-expanded={!folded}
                        aria-controls={`rules-${g.id}`}
                        onClick={() => setFoldSet((m) => new Map(m).set(g.id, !folded))}
                      >
                        {folded ? "Show rules" : "Fold"}
                      </Button>
                    ) : null}
                    {/* The section's blank rules in one click (V1.1 P0-6); a rule already marked keeps its result. */}
                    {/* Stays in place once the section is done, so nothing moves under the pointer and focus stays put. */}
                    {keyed.length > 0 && !folded ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-32 justify-start font-normal aria-disabled:cursor-default aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent"
                        aria-label={blank ? `Mark rest met: ${g.title}` : `${g.title}: all marked`}
                        aria-disabled={blank ? undefined : true}
                        onClick={(e) => {
                          if (!blank) return;
                          markedAt.current = e.timeStamp;
                          store().markAllMet(slug, g.id);
                          say(`${g.title}: the rest marked met. Ctrl+Z to undo.`);
                        }}
                      >
                        <Check aria-hidden strokeWidth={1.5} className="size-3.5" /> {blank ? "Mark rest met" : "All marked"}
                      </Button>
                    ) : null}
                    <span className="type-label font-normal text-muted-foreground">{g.graded ? "Graded section" : "Not graded"}</span>
                  </span>
                </div>
                <ul id={`rules-${g.id}`} hidden={folded} className="flex flex-col divide-y divide-border">
                  {g.rules.map((r) => {
                    if (r.kind === "info" && tipInfos.includes(r)) return null;
                    if (hiddenActive && isOutcomeScopedRule(r)) return null;
                    const waits = !hiddenActive && v.outcome === null && isOutcomeScopedRule(r);
                    const appliesElsewhere = !hiddenActive && v.outcome !== null && isOutcomeScopedRule(r) && r.appliesTo !== v.outcome;
                    if (waits)
                      return (
                        <li key={r.id} className="type-label py-1.5 text-muted-foreground">
                          {r.text} · set the stop to grade this
                        </li>
                      );
                    if (appliesElsewhere) return null;
                    const n = keyed.indexOf(r);
                    return (
                      <RuleRow
                        key={r.id}
                        rule={r}
                        keyNumber={isCurrent && n >= 0 && n < 9 ? n + 1 : null}
                        nextRef={r === unanswered[0] ? nextRule : undefined}
                        firstRadioRef={(el) => {
                          if (el) ruleRadioRefs.current.set(r.id, el);
                          else ruleRadioRefs.current.delete(r.id);
                        }}
                        result={draft.results[r.id]}
                        reason={draft.reasons[r.id] ?? ""}
                        onSet={(res) => set(r, res)}
                        onReason={(text) => store().change(slug, (d) => ({ ...d, reasons: { ...d.reasons, [r.id]: text } }))}
                        onDone={backToPanel}
                        discretionary={draft.discretionary}
                        resultDependent={hideResults && isRevealed && isOutcomeScopedRule(r)}
                        reasonRef={(el) => {
                          if (el) reasonInputs.current.set(r.id, el);
                          else reasonInputs.current.delete(r.id);
                        }}
                      />
                    );
                  })}
                  {hasDeferred ? (
                    <li className="type-label flex flex-col gap-0.5 py-2 text-muted-foreground">
                      <span className="font-medium text-foreground tabular-nums">
                        {deferred} {deferred === 1 ? "result-dependent rule" : "result-dependent rules"}
                      </span>
                      <span>Shown after you reveal the result</span>
                    </li>
                  ) : null}
                </ul>
              </section>
            );
          })}

          {v.model ? (
            // From lg the needed tags are in the rail's Quick picks only; this card keeps the rest.
            <section
              aria-label="Tags"
              className={cn("card-surface flex flex-col gap-3 p-4", mainCategories.every((c) => quickCategories.includes(c)) && !moreCategories.length && "lg:hidden")}
            >
              <h2 className="type-card-title">Tags</h2>
              {mainCategories.map((c) => (
                <div key={c.id} className={quickCategories.includes(c) ? "lg:hidden" : undefined}>
                  <ChipGroup
                    model={v.model?.name}
                    category={c}
                    chosen={proj.tagIds}
                    auto={auto}
                    onToggle={(id) => toggleTag(c, id)}
                    groupRef={(el) => {
                      if (el) chipGroups.current.set(c.id, el);
                      else chipGroups.current.delete(c.id);
                    }}
                  />
                </div>
              ))}
              {moreCategories.length ? (
                <details ref={moreRef} open={moreOpen} onToggle={(e) => setMoreOpen((e.target as HTMLDetailsElement).open)} className="flex flex-col gap-3">
                  <summary className="type-label cursor-pointer text-muted-foreground">
                    More tags
                  </summary>
                  <div className="mt-3 flex flex-col gap-3">
                    {moreCategories.map((c) => (
                      <ChipGroup
                        model={v.model?.name}
                        key={c.id}
                        category={c}
                        chosen={proj.tagIds}
                        auto={auto}
                        onToggle={(id) => toggleTag(c, id)}
                        groupRef={(el) => {
                          if (el) chipGroups.current.set(c.id, el);
                          else chipGroups.current.delete(c.id);
                        }}
                      />
                    ))}
                  </div>
                </details>
              ) : null}
            </section>
          ) : null}

          <section data-tap-group="chips" aria-labelledby="grade-emotion" className="card-surface flex flex-col gap-2 p-4 lg:hidden">
            <h2 id="grade-emotion" className="type-card-title">
              Emotion <span className="type-label font-normal text-muted-foreground">· optional</span>
            </h2>
            <div ref={emotionGroup} role="radiogroup" aria-labelledby="grade-emotion" className="flex flex-col gap-2" onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
              const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
              if (i < 0) return;
              e.preventDefault();
              buttons[(i + (e.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length]?.focus();
            }}>
              {(["positive", "negative"] as const).map((side, sideIdx) => (
                <div key={side} className="flex flex-wrap items-center gap-1.5">
                  <span className="type-micro w-16 text-muted-foreground">{side === "positive" ? "Positive" : "Negative"}</span>
                  {RULES.emotions.value[side].map((em: Emotion, emIdx: number) => {
                    const checked = draft.emotion === em;
                    const tabbable = checked || (draft.emotion === null && sideIdx === 0 && emIdx === 0);
                    return (
                    <button
                      key={em}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      tabIndex={tabbable ? 0 : -1}
                      onClick={() => {
                        acted();
                        store().change(slug, (d) => ({ ...d, emotion: d.emotion === em ? null : em }));
                        backToPanel();
                      }}
                      className={cn(
                        "type-label h-7 rounded-sm px-2 transition-colors duration-(--duration-ui) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring max-sm:min-h-10 max-sm:px-3",
                        checked ? "chip-on" : "chip-off",
                      )}
                    >
                      {em}
                    </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </section>

          <section aria-label="Execution rating" className="card-surface flex flex-col gap-2 p-4 lg:hidden">
            <ExecutionStarsPicker
              value={executionStars}
              groupRef={starsGroup}
              onChange={(stars) => {
                acted();
                setExecutionStars(stars);
                say(stars === null ? "Execution rating cleared." : `${stars} of 5 stars, your execution rating.`);
              }}
              onEscape={backToPanel}
            />
          </section>

          {snapshotNow ? (
            <SnapshotPreview snapshot={snapshotNow} hiddenActive={hiddenActive} projectedScore={proj.score} projectedVerdict={proj.verdict} />
          ) : v.model ? (
            <p className="type-label text-muted-foreground">What&apos;s saved shows once the stop is set: without R the trade has no result yet.</p>
          ) : null}
        </div>
      </div>

      {/* Below lg the score bar stays at the bottom; from lg it sits in the left rail (V1.1 P0-6). */}
      <section aria-label="Score and verdict" className="sticky bottom-0 z-10 -mx-4 border-t border-border bg-background/95 px-4 py-2 backdrop-blur sm:py-3 md:-mx-6 md:px-6 lg:hidden">
        {/* Audit P2-10: on a phone the needed tag picks sit below every rule, so the bar says how many
            are left and jumps there; gone once they are all picked. */}
        {neededLeft.length ? (
          <button
            type="button"
            onClick={() => {
              const target = neededLeft[0]!;
              const group = chipGroups.current.get(target.id);
              group?.scrollIntoView({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
              group?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
            }}
            className="type-label mb-2 inline-flex h-11 items-center gap-1.5 rounded-sm px-2 chip-off outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:hidden"
          >
            Tags {quickCategories.length - neededLeft.length}/{quickCategories.length}
            <span className="text-muted-foreground">· pick {neededLeft.map((c) => c.label).join(", ")}</span>
          </button>
        ) : null}
        {/* Keep server errors and Reload full width. */}
        {serverError ? (
          <div role="alert" className="mb-2 flex items-center justify-between gap-2 sm:hidden">
            <p className="type-label text-warn">{serverError.message}</p>
            {serverError.conflict ? (
              <Button variant="outline" size="sm" className="shrink-0 max-sm:min-h-10" onClick={() => window.location.reload()}>
                Reload
              </Button>
            ) : null}
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-2 not-empty:mb-2 sm:hidden">
          {!serverError && proj.problems.length ? (
            <p role={problem && proj.problems.includes(problem) ? "alert" : undefined} className="type-label my-1 text-warn">
              {problem && proj.problems.includes(problem) ? problem : proj.problems[0]}
            </p>
          ) : null}
          {nextAction}
        </div>
        <div className="flex items-center gap-2 sm:hidden">
          <ScoreRing score={proj.score} verdict={proj.verdict} className="size-10" />
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="line-clamp-2 text-sm font-semibold tabular-nums">
              {proj.score && proj.score.total ? `${proj.score.passed}/${proj.score.total}` : "—"}{" "}
              {/* Until every rule is marked the problem line above says what is left, so no "open" verdict here. */}
              {proj.verdict === "open" ? null : (
                <span key={stamp} className={cn(stamp > 0 && "verdict-stamp", proj.verdict === "rule-break" ? "text-crimson" : proj.verdict === "discretionary" ? "text-moonlight" : "text-muted-foreground")}>
                  {proj.verdict === "rule-break" ? "Rule break" : verdictText}
                  {proj.letter === "A+" ? " · A+" : ""}
                </span>
              )}
            </p>
          </div>
          <Button
            variant="ghost"
            className="min-h-10 px-2 aria-disabled:cursor-default aria-disabled:text-muted-foreground"
            aria-keyshortcuts="a"
            aria-disabled={restBlank === 0 ? true : undefined}
            onClick={(e) => markRest(e.timeStamp)}
          >
            {restBlank ? `Mark all ${restBlank} met` : "Marked"}
          </Button>
          <Button
            variant={restBlank > 0 ? "secondary" : "default"}
            onClick={(e) => saveAndNext(e.timeStamp)}
            size="lg"
            className="shrink-0 max-sm:min-h-10"
            disabled={saving || hasConflict}
            aria-busy={saving || undefined}
          >
            {saving ? "Saving…" : primaryLabel}
          </Button>
        </div>
        <div className="hidden sm:block">{scoreBlock(false)}</div>
      </section>
      <ShortcutSheet open={keysOpen} onOpenChange={setKeysOpen} title="Grading shortcuts" items={shortcutItems} />
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </div>
  );
}
