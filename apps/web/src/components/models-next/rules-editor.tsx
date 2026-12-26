"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  activeGroups,
  APPLIES_TO,
  APPLIES_TO_LABELS,
  AUTO_CHECK_LABELS,
  inScope,
  mistakesCategory,
  oneLine,
  RULE_KIND_LABELS,
  RULE_KINDS,
  type AppliesTo,
  type AutoCheck,
  type ModelRule,
  type ModelRuleGroup,
  type RuleKind,
  type TradingModel,
} from "@chartemis/core";
import { AlertTriangle, Archive, ChevronDown, GripVertical, Info, Lock, MoreVertical, PenLine, Plus, RotateCcw, Settings2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { focusSoon } from "@/components/editing/editing";
import { InfoTip } from "@/components/info-tip";
import { SMALL_SAMPLE } from "@/components/sample-size";
import { Pick } from "@/components/settings/form-parts";
import { signedR } from "@/components/reports/stat-parts";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { passMarkLabel } from "./shared";
import { uid, useFigures, useModels, useModelsBackend, type ModelEntry, type RuleFigure, type SaveStatus } from "./store";

const ruleInputId = (id: string) => `rule-${id}`;
/** One grid for the column headers and every rule row from `xl`, stacking cleanly below `xl`. */
const ROW_GRID = "xl:grid-cols-[1.75rem_7.5rem_minmax(16rem,1fr)_minmax(0,13rem)_4.5rem_9.5rem_2rem] xl:gap-x-3 2xl:grid-cols-[1.75rem_7.5rem_minmax(16rem,1fr)_minmax(0,16rem)_4.5rem_19rem_2rem] 2xl:gap-x-4";

/** What a template rule carries beyond the model shape (src, the quote it restates). */
type SourcedRule = ModelRule & { readonly src?: string; readonly quote?: string; readonly reworded?: true };

/** "audit_rubric.md §1 ⭐2 SLQ" → "audit_rubric.md §1 star 2 SLQ" (no decorative star glyph). */
const plainSrc = (src: string) => src.replace(/⭐\s?(\d)/g, "star $1");

/** Short names for the rule row and its menu (V1.1 P1-10). */
const AUTO_CHECK_SHORT: Readonly<Record<AutoCheck, string>> = { stop: "stop set", "risk-cap": "risk within cap", window: "in a window" };

function useEditor(modelId: string) {
  const edit = useModels((s) => s.edit);
  return (op: Parameters<typeof edit>[1], announcement?: string) => edit(modelId, op, announcement);
}

/**
 * Text that reads as plain text and edits in place on click (one line: Enter never adds a line).
 * Committed on Enter or blur; Escape puts the saved text back. It grows with long rules.
 */
export function InlineText({
  id,
  value,
  label,
  onCommit,
  onEnter,
  onEmpty,
  className,
  placeholder,
}: {
  id: string;
  value: string;
  label: string;
  onCommit: (text: string) => void;
  onEnter?: () => void;
  /** A row that is still empty when left (a new rule never filled in). */
  onEmpty?: () => void;
  className?: string;
  placeholder?: string;
}) {
  const cancelled = useRef(false);
  const [draft, setDraft] = useState(value);
  // A saved value that changes elsewhere (Undo, another field) replaces the draft.
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    setDraft(value);
  }
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      if (!value) onEmpty?.();
      return;
    }
    const text = oneLine(draft).trim();
    if (text && text !== value) onCommit(text);
    else if (!text && !value) onEmpty?.();
    else setDraft(value);
  };
  return (
    <Textarea
      id={id}
      rows={1}
      aria-label={label}
      value={draft}
      placeholder={placeholder}
      onChange={(e) => setDraft(oneLine(e.target.value))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const hasText = draft.trim().length > 0;
          (e.target as HTMLTextAreaElement).blur();
          if (hasText) onEnter?.();
        }
        if (e.key === "Escape") {
          // Escape is "never mind": put the saved text back and leave without saving.
          cancelled.current = true;
          setDraft(value);
          (e.target as HTMLTextAreaElement).blur();
        }
      }}
      className={cn(
        "min-h-7 resize-none pointer-coarse:min-h-11 pointer-coarse:py-3 border-transparent bg-transparent px-1.5 py-1 leading-5 shadow-none [field-sizing:content] hover:border-input focus-visible:border-ring",
        className,
      )}
    />
  );
}

/** Kept, as "4/5", greyed under 10 trades; nothing when the rule isn't graded or has no trades. */
function KeptCell({ stats, kind }: { stats: RuleFigure | undefined; kind: RuleKind }) {
  if (kind === "info") return <span className="type-label text-muted-foreground">Not graded</span>;
  if (!stats || stats.applied === 0) return <span className="type-label text-muted-foreground">—</span>;
  return (
    <span className={cn("text-[13px] tabular-nums", stats.applied < SMALL_SAMPLE ? "text-muted-foreground" : "text-foreground")}>
      {stats.kept}/{stats.applied}
    </span>
  );
}

/**
 * Cost of missing: (average net R when missed − when kept) × misses, the mistake-cost rule. When
 * missing did better, it says so in neutral words rather than a positive "cost" (Q44).
 */
function CostCell({ stats }: { stats: RuleFigure | undefined }) {
  if (!stats || stats.applied === 0 || stats.missed === 0) return <span className="type-label text-muted-foreground">{stats?.applied ? "Never missed" : "—"}</span>;
  // The smaller side decides how far to trust the gap (Codex review W3), and both counts are shown.
  const kept = stats.applied - stats.missed;
  const small = Math.min(kept, stats.missed) < SMALL_SAMPLE;
  const counts = `(missed ${stats.missed} · kept ${kept})`;
  const detail = [
    stats.keptAvgR !== null ? `kept ${signedR(stats.keptAvgR)} average` : null,
    stats.missedAvgR !== null ? `missed ${signedR(stats.missedAvgR)} average` : null,
  ]
    .filter(Boolean)
    .join(", ");
  // Hide noisy cost figures when missed fewer than 3 times (P2-1).
  if (stats.missed < 3) {
    const title = [detail, "Cost is shown once a rule has been missed at least 3 times."].filter(Boolean).join(". ");
    return (
      <span title={title} className="text-[13px] tabular-nums text-muted-foreground">
        Low sample (n = {stats.missed})
      </span>
    );
  }
  // Decided on the rounded value, so a tiny difference never reads as a cost (Q76); a tie is neutral (Q77 open).
  const cost = stats.costR === null ? null : Math.round(stats.costR * 100) / 100;
  const text =
    cost === null
      ? `Missed ${stats.missed}`
      : cost < 0
        ? `${signedR(cost)} ${counts}`
        : cost > 0
          ? `Outperformed when missed ${counts}`
          : `No difference ${counts}`;
  const title = [detail, cost !== null && cost > 0 ? "Execution is graded separately from outcome." : null].filter(Boolean).join(". ");
  return (
    <span title={title} className={cn("text-[13px] tabular-nums", small || cost === null || cost >= 0 ? "text-muted-foreground" : "text-foreground")}>
      {text}
    </span>
  );
}

function KindChip({ rule, onChange }: { rule: ModelRule; onChange: (k: RuleKind) => void }) {
  const Icon = rule.kind === "hard" ? Lock : rule.kind === "info" ? Info : null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Kind: ${RULE_KIND_LABELS[rule.kind]}. Change kind`}
        className={cn(
          "group/kind mt-0.5 inline-flex h-7 items-center justify-between gap-1 whitespace-nowrap rounded-md border border-transparent bg-raised/60 px-2 text-[12px] outline-none transition-colors hover:border-input hover:bg-raised focus-visible:border-input focus-visible:ring-2 focus-visible:ring-ring data-[popup-open]:border-input data-[popup-open]:bg-raised",
          rule.kind === "hard" ? "font-medium text-foreground" : rule.kind === "info" ? "text-moonlight" : "text-muted-foreground",
        )}
      >
        <span className="flex items-center gap-1">
          {Icon ? <Icon aria-hidden strokeWidth={1.5} className="size-3.5" /> : null}
          {RULE_KIND_LABELS[rule.kind]}
        </span>
        <ChevronDown aria-hidden strokeWidth={1.5} className="size-3 opacity-0 transition-opacity group-hover/kind:opacity-100 group-focus-visible/kind:opacity-100 group-data-[popup-open]/kind:opacity-100" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuRadioGroup value={rule.kind} onValueChange={(v) => onChange(v as RuleKind)}>
          {RULE_KINDS.map((k) => (
            <DropdownMenuRadioItem key={k} value={k} closeOnClick>
              <span className="flex flex-col">
                <span>{RULE_KIND_LABELS[k]}</span>
                <span className="type-label text-muted-foreground">
                  {k === "check" ? "Graded on every trade it applies to." : k === "hard" ? "A miss makes the verdict Rule break." : "Shown while grading; never graded."}
                </span>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RuleRow({
  rule,
  group,
  model,
  index,
  count,
  stats,
  failed,
  onAddAfter,
  onMoved,
}: {
  rule: SourcedRule;
  group: ModelRuleGroup;
  model: TradingModel;
  index: number;
  count: number;
  stats: RuleFigure | undefined;
  failed: boolean;
  onAddAfter: () => void;
  onMoved: (message: string) => void;
}) {
  const edit = useEditor(model.id);
  const library = useModels((s) => s.library);
  const discardNewRule = useModels((s) => s.discardNewRule);
  const setAutoCheck = useModels((s) => s.setAutoCheck);
  const replaceRule = useModels((s) => s.replaceRule);
  const [detailOpen, setDetailOpen] = useState(false);
  // A scored rule's new wording waits here until you say whether the trading condition changed (Q177).
  const [reworded, setReworded] = useState<string | null>(null);
  const [textKey, setTextKey] = useState(0);
  const askRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (reworded !== null) askRef.current?.focus();
  }, [reworded]);
  const keepWording = () => {
    if (reworded === null) return;
    edit({ op: "rule.update", id: rule.id, fields: { text: reworded } }, `Saved "${reworded}"`);
    setReworded(null);
  };
  const newCondition = () => {
    if (reworded === null) return;
    replaceRule(model.id, rule.id, reworded);
    setReworded(null);
  };
  const cancelReword = () => {
    setReworded(null);
    setTextKey((k) => k + 1);
    focusSoon(ruleInputId(rule.id));
  };
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: rule.id });
  const mistakes = mistakesCategory(library);
  const tags = mistakes?.tags.filter((t) => !t.archived && inScope(t, model.id)) ?? [];
  const tag = rule.mistakeTagId ? mistakes?.tags.find((t) => t.id === rule.mistakeTagId) : undefined;
  const siblings = group.rules.filter((r) => !r.archived);
  const moveTo = (to: number) => {
    if (to < 0 || to >= siblings.length) return;
    const beforeId = to < index ? siblings[to]!.id : (siblings[to + 1]?.id ?? null);
    edit({ op: "rule.move", id: rule.id, groupId: group.id, beforeId });
    onMoved(`Rule moved to position ${to + 1} of ${siblings.length}.`);
  };
  const otherGroups = activeGroups(model).filter((g) => g.id !== group.id);

  return (
    <li
      data-tap-group
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "grid grid-cols-[1.75rem_minmax(0,1fr)_2rem] items-start gap-x-2 gap-y-1.5 py-2.5 xl:gap-y-0 xl:py-1.5",
        ROW_GRID,
        "group/row border-b border-border last:border-b-0",
        isDragging && "relative z-10 rounded-md bg-raised",
        failed && "border-l-2 border-l-ochre pl-1",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Reorder "${rule.text}". Space to pick up, arrows to move, or Alt+arrow.`}
        onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            moveTo(index + (e.key === "ArrowUp" ? -1 : 1));
            return;
          }
          listeners?.onKeyDown?.(e);
        }}
        className="col-start-1 row-start-1 mt-0.5 inline-flex size-7 cursor-grab items-center justify-center rounded-md text-muted-foreground opacity-40 outline-none group-hover/row:opacity-100 hover:bg-raised focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
      >
        <GripVertical aria-hidden strokeWidth={1.5} className="size-4" />
      </button>

      <div className="col-start-2 row-start-1 flex min-w-0 flex-col xl:col-start-3">
        <div className="flex items-start gap-1">
          <InlineText
            key={textKey}
            id={ruleInputId(rule.id)}
            value={rule.text}
            label={`Rule ${index + 1} in ${group.title}`}
            onCommit={(text) =>
              // Info rules never score, and a new rule's first words are no change of condition: saved as typed.
              rule.kind === "info" || !rule.text ? edit({ op: "rule.update", id: rule.id, fields: { text } }, `Saved "${text}"`) : setReworded(text)
            }
            onEnter={onAddAfter}
            onEmpty={() => discardNewRule(model.id, rule.id)}
            placeholder="New rule"
            className="min-w-0 flex-1 text-[14px]"
          />
          {rule.src ? (
            <InfoTip
              label={`Source: ${plainSrc(rule.src)}${rule.reworded ? ". Reworded" : ""}`}
              text={`${plainSrc(rule.src)}${rule.reworded && rule.quote ? ` · reworded from "${rule.quote}"` : ""}`}
              icon={rule.reworded ? <PenLine aria-hidden strokeWidth={1.5} className="size-3.5" /> : undefined}
              className="mt-1 m-0 opacity-60 group-hover/row:opacity-100 focus-visible:opacity-100"
              contentClassName="max-w-sm"
            />
          ) : null}
        </div>
        {reworded !== null ? (
          <div
            role="group"
            aria-label="What did this edit change?"
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                cancelReword();
              }
            }}
            className="ml-1.5 mt-1.5 flex flex-col gap-2 rounded-md border border-border bg-raised px-3 py-2.5"
          >
            <p className="text-[13px] text-foreground">Is this the same rule in clearer words, or a different trading condition?</p>
            <div className="flex flex-wrap gap-2">
              <Button ref={askRef} size="sm" variant="outline" onClick={keepWording}>
                Same rule, clearer words
              </Button>
              <Button size="sm" variant="outline" onClick={newCondition}>
                A different condition
              </Button>
              <Button size="sm" variant="ghost" onClick={cancelReword}>
                Cancel
              </Button>
            </div>
            <p className="text-[12px] text-muted-foreground">
              A different condition is saved as a new rule in this place. The old wording keeps its grades and history, and backtests start a new rule set.
            </p>
          </div>
        ) : null}
        {detailOpen ? (
          <Textarea
            aria-label={`Detail for "${rule.text}"`}
            defaultValue={rule.detail ?? ""}
            autoFocus
            onBlur={(e) => {
              const detail = e.target.value.trim();
              if (detail !== (rule.detail ?? "")) edit({ op: "rule.update", id: rule.id, fields: { detail: detail || undefined } }, "Detail saved.");
              setDetailOpen(false);
            }}
            className="ml-1.5 mt-1 min-h-14 text-[13px]"
          />
        ) : rule.detail ? (
          <button
            type="button"
            onClick={() => setDetailOpen(true)}
            className="ml-1.5 rounded-sm text-left text-[13px] text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {rule.detail}
          </button>
        ) : null}
      </div>

      <div className="col-span-2 col-start-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 xl:contents">
        <div className="xl:col-start-2 xl:row-start-1">
          <KindChip
            rule={rule}
            onChange={(kind) => edit({ op: "rule.update", id: rule.id, fields: kind === "info" ? { kind, mistakeTagId: null } : { kind } }, `Kind set to ${RULE_KIND_LABELS[kind]}.`)}
          />
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted-foreground xl:col-start-4 xl:row-start-1 xl:pt-1">
          {rule.appliesTo !== "always" ? <span>{APPLIES_TO_LABELS[rule.appliesTo]} only</span> : null}
          {rule.autoCheck && rule.kind !== "info" ? <span className="text-moonlight">Checked for you: {AUTO_CHECK_SHORT[rule.autoCheck]}</span> : null}
          {tag ? (
            <span className={cn("truncate", tag.archived && "text-warn")}>
              → {tag.value}
              {tag.archived ? " (archived)" : ""}
            </span>
          ) : null}
        </div>

        <div className="flex items-baseline gap-1 xl:col-start-5 xl:row-start-1 xl:block xl:pt-1 xl:text-right">
          <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
            Kept
          </span>
          <KeptCell stats={stats} kind={rule.kind} />
        </div>
        <div className="flex items-baseline gap-1 xl:col-start-6 xl:row-start-1 xl:block xl:pt-1 xl:text-right">
          {rule.kind === "info" ? null : (
            <>
              <span aria-hidden className="type-micro text-muted-foreground xl:hidden">
                Cost
              </span>
              <CostCell stats={stats} />
            </>
          )}
        </div>
      </div>

      <div className="col-start-3 row-start-1 xl:col-start-7">
        <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`"${rule.text}" actions`}
          className="mt-0.5 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MoreVertical aria-hidden strokeWidth={1.5} className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Applies to · {APPLIES_TO_LABELS[rule.appliesTo]}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-48">
              <DropdownMenuRadioGroup
                value={rule.appliesTo}
                onValueChange={(v) => edit({ op: "rule.update", id: rule.id, fields: { appliesTo: v as AppliesTo } }, `Applies to ${APPLIES_TO_LABELS[v as AppliesTo]}.`)}
              >
                {APPLIES_TO.map((a) => (
                  <DropdownMenuRadioItem key={a} value={a} closeOnClick>
                    {APPLIES_TO_LABELS[a]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {rule.kind === "info" ? null : (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Check for me · {rule.autoCheck ? AUTO_CHECK_SHORT[rule.autoCheck] : "off"}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-72">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Grading fills Met or Missed from the trade; you confirm</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={rule.autoCheck ?? "off"} onValueChange={(v) => setAutoCheck(model.id, rule.id, v === "off" ? null : (v as AutoCheck))}>
                    <DropdownMenuRadioItem value="off" closeOnClick>
                      Off, I check it
                    </DropdownMenuRadioItem>
                    {(Object.keys(AUTO_CHECK_LABELS) as AutoCheck[]).map((a) => (
                      <DropdownMenuRadioItem key={a} value={a} closeOnClick>
                        {AUTO_CHECK_LABELS[a]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          {rule.kind === "info" ? null : (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Mistakes tag · {tag ? tag.value : "none"}</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-60">
                <DropdownMenuGroup>
                <DropdownMenuLabel>Added when this rule is missed</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={rule.mistakeTagId ?? "none"}
                  onValueChange={(v) => edit({ op: "rule.update", id: rule.id, fields: { mistakeTagId: v === "none" ? null : v } }, "Mistakes tag saved.")}
                >
                  <DropdownMenuRadioItem value="none" closeOnClick>
                    No tag
                  </DropdownMenuRadioItem>
                  {tags.map((t) => (
                    <DropdownMenuRadioItem key={t.id} value={t.id} closeOnClick>
                      {t.value}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
                </DropdownMenuGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          <DropdownMenuItem onClick={() => setDetailOpen(true)}>{rule.detail ? "Edit detail" : "Add detail"}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={index === 0} onClick={() => moveTo(index - 1)}>
            Move up
          </DropdownMenuItem>
          <DropdownMenuItem disabled={index === count - 1} onClick={() => moveTo(index + 1)}>
            Move down
          </DropdownMenuItem>
          {otherGroups.length ? (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Move to group</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="w-52">
                {otherGroups.map((g) => (
                  <DropdownMenuItem
                    key={g.id}
                    onClick={() => {
                      edit({ op: "rule.move", id: rule.id, groupId: g.id, beforeId: null }, `Moved to ${g.title}.`);
                      onMoved(`Rule moved to ${g.title}.`);
                    }}
                  >
                    {g.title}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              const next = siblings[index + 1] ?? siblings[index - 1];
              edit({ op: "rule.archive", id: rule.id }, `Archived "${rule.text}"`);
              focusSoon(next ? ruleInputId(next.id) : `add-rule-${group.id}`);
            }}
          >
            <Archive aria-hidden strokeWidth={1.5} /> Archive rule
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      </div>
    </li>
  );
}

function GroupCard({
  group,
  model,
  numeral,
  groupIndex,
  groupCount,
  stats,
  failedRuleId,
  onMoved,
}: {
  group: ModelRuleGroup;
  model: TradingModel;
  numeral: string | null;
  groupIndex: number;
  groupCount: number;
  stats: ReadonlyMap<string, RuleFigure>;
  failedRuleId: string | null;
  onMoved: (message: string) => void;
}) {
  const edit = useEditor(model.id);
  const rules = group.rules.filter((r) => !r.archived);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const groups = activeGroups(model);
  const titleId = `group-${group.id}`;
  const textOf = (id: string | number) => rules.find((r) => r.id === id)?.text || "New rule";

  const addRule = (afterId: string | null) => {
    const id = uid();
    const at = afterId ? rules.findIndex((r) => r.id === afterId) : rules.length - 1;
    edit({ op: "rule.create", id, groupId: group.id, beforeId: rules[at + 1]?.id ?? null, rule: { text: "", kind: "check", appliesTo: "always", mistakeTagId: null } }, "Added a rule");
    focusSoon(ruleInputId(id));
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = rules.map((r) => r.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    edit({ op: "rule.move", id: String(active.id), groupId: group.id, beforeId: to < from ? ids[to]! : (ids[to + 1] ?? null) });
    onMoved(`Rule moved to position ${to + 1} of ${ids.length}.`);
  };
  const moveGroup = (to: number) => {
    if (to < 0 || to >= groups.length) return;
    const beforeId = to < groupIndex ? groups[to]!.id : (groups[to + 1]?.id ?? null);
    edit({ op: "group.move", id: group.id, beforeId }, `${group.title} moved.`);
  };

  return (
    <section aria-labelledby={titleId} className="card-surface flex flex-col px-4 pb-2 pt-3">
      <div className="flex flex-wrap items-center gap-3 border-b border-border pb-2">
        <div className="flex min-w-0 flex-1 flex-col">
          {numeral ? <span className="pl-1.5 type-label text-muted-foreground">Section {numeral}</span> : null}
          <h2 id={titleId} className="sr-only">
            {group.title}
          </h2>
          <InlineText
            id={`group-title-${group.id}`}
            value={group.title}
            label="Group title"
            onCommit={(title) => edit({ op: "group.update", id: group.id, fields: { title } }, "Group title saved.")}
            className="max-w-96 text-[15px] font-semibold"
          />
        </div>
        <label className="flex items-center gap-2 type-label" title={group.graded ? "Passes only when every applicable rule is met." : "Rules here are ticked but don't count toward the score."}>
            <Switch
              aria-label={`Graded section: ${group.title}`}
              aria-describedby={`graded-hint-${group.id}`}
              checked={group.graded}
              onCheckedChange={(graded) => {
                const count = activeGroups(model).filter((g) => (g.id === group.id ? graded : g.graded)).length;
                edit(
                  { op: "group.update", id: group.id, fields: { graded } },
                  `${group.title} ${graded ? "is a graded section" : "is not graded"}. Pass mark now ${passMarkLabel(model.passMark, count)}`,
                );
              }}
            />
            <span id={`graded-hint-${group.id}`} className="sr-only">
              {group.graded ? "Passes only when every applicable rule is met." : "Rules here are ticked but don't count toward the score."}
            </span>
            Graded section
        </label>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`${group.title} actions`}
            className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
          >
            <MoreVertical aria-hidden strokeWidth={1.5} className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem disabled={groupIndex === 0} onClick={() => moveGroup(groupIndex - 1)}>
              Move group up
            </DropdownMenuItem>
            <DropdownMenuItem disabled={groupIndex === groupCount - 1} onClick={() => moveGroup(groupIndex + 1)}>
              Move group down
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => edit({ op: "group.archive", id: group.id }, `Archived the group "${group.title}"`)}>
              <Archive aria-hidden strokeWidth={1.5} /> Archive group
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {rules.length ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements: {
              onDragStart: ({ active }) => `Picked up "${textOf(active.id)}".`,
              onDragOver: ({ active, over }) =>
                over ? `"${textOf(active.id)}" is over position ${rules.findIndex((r) => r.id === over.id) + 1} of ${rules.length}.` : `"${textOf(active.id)}" is outside the list.`,
              onDragEnd: ({ active, over }) => (over ? `"${textOf(active.id)}" dropped at position ${rules.findIndex((r) => r.id === over.id) + 1}.` : `"${textOf(active.id)}" dropped.`),
              onDragCancel: ({ active }) => `Moving "${textOf(active.id)}" cancelled.`,
            },
          }}
        >
          <SortableContext items={rules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
            <ul aria-label={`Rules in ${group.title}`}>
              {rules.map((r, i) => (
                <RuleRow
                  key={r.id}
                  rule={r as SourcedRule}
                  group={group}
                  model={model}
                  index={i}
                  count={rules.length}
                  stats={stats.get(r.id)}
                  failed={r.id === failedRuleId}
                  onAddAfter={() => addRule(r.id)}
                  onMoved={onMoved}
                />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      ) : (
        <p className="py-2 type-label text-muted-foreground">No rules yet.</p>
      )}
      <Button id={`add-rule-${group.id}`} variant="ghost" size="sm" className="mt-1 self-start text-muted-foreground" onClick={() => addRule(rules.at(-1)?.id ?? null)}>
        <Plus aria-hidden strokeWidth={1.5} /> Add rule
      </Button>
    </section>
  );
}

const STATUS_TEXT: Readonly<Record<SaveStatus, string>> = {
  saved: "Saved",
  saving: "Saving…",
  failed: "Couldn't save your last change.",
  conflict: "This model was changed in another tab.",
};

/** The save status line's text: a failure says why, when the server said. */
export function statusText(status: SaveStatus, problem: string | undefined): string {
  if (problem && status === "failed") return `Couldn't save: ${problem}`;
  if (problem && status === "conflict") return problem;
  return STATUS_TEXT[status];
}

function ModelSettings({ model }: { model: TradingModel }) {
  const edit = useEditor(model.id);
  const [minRProblem, setMinRProblem] = useState("");
  const graded = activeGroups(model).filter((g) => g.graded);
  const base = [
    { value: "none", label: "None" },
    ...(graded.length
      ? Array.from({ length: graded.length }, (_, i) => ({ value: String((i + 1) / graded.length), label: `${i + 1} of ${graded.length}` }))
      : [50, 60, 70, 80, 90, 100].map((p) => ({ value: String(p / 100), label: `${p}%` }))),
  ];
  // A pass mark set for another section count still reads in words, never as a raw fraction.
  const passOptions =
    model.passMark === null || base.some((o) => o.value !== "none" && Math.abs(Number(o.value) - model.passMark!) < 1e-9)
      ? base
      : [...base, { value: String(model.passMark), label: passMarkLabel(model.passMark, graded.length) }];
  return (
    <section aria-labelledby="rules-settings" className="card-surface flex flex-wrap items-end gap-4 p-4">
      <h2 id="rules-settings" className="sr-only">
        Model settings
      </h2>
      <label className="flex min-w-64 flex-col gap-1 type-label text-muted-foreground">
        Name
        <InlineText
          id="model-name-input"
          value={model.name}
          label="Model name"
          onCommit={(name) => edit({ op: "model.update", fields: { name } }, "Name saved.")}
          className="border-input text-foreground"
        />
      </label>
      <div className="flex w-44 flex-col gap-1">
        <span className="type-label text-muted-foreground">Pass mark</span>
        <Pick<string>
          id="pass-mark"
          label="Pass mark"
          value={model.passMark === null ? "none" : (passOptions.find((o) => Math.abs(Number(o.value) - model.passMark!) < 1e-9)?.value ?? String(model.passMark))}
          options={passOptions}
          onChange={(v) => edit({ op: "model.update", fields: { passMark: v === "none" ? null : Number(v) } }, `Pass mark ${passMarkLabel(v === "none" ? null : Number(v), graded.length)}.`)}
        />
      </div>
      <label className="flex w-36 flex-col gap-1 type-label text-muted-foreground">
        Minimum reward (R)
        <Input
          type="number"
          min={0}
          step={0.5}
          defaultValue={model.minR ?? ""}
          key={model.minR ?? "none"}
          aria-invalid={minRProblem ? true : undefined}
          aria-describedby={minRProblem ? "min-r-problem" : undefined}
          onBlur={(e) => {
            const v = e.target.value === "" ? null : Number(e.target.value);
            if (v !== null && !(Number.isFinite(v) && v > 0 && v <= 100)) {
              setMinRProblem("Must be above 0R and at most 100R.");
              e.target.value = model.minR === null ? "" : String(model.minR);
              return;
            }
            setMinRProblem("");
            if (v !== model.minR) edit({ op: "model.update", fields: { minR: v } }, "Minimum reward saved.");
          }}
          className="h-9"
        />
        {minRProblem ? (
          <span id="min-r-problem" className="text-warn">
            {minRProblem}
          </span>
        ) : null}
      </label>
      <p className="type-label max-w-[44ch] text-muted-foreground">Below the pass mark, or with a hard rule missed, a trade&apos;s verdict is &quot;Rule break, review required&quot;.</p>
    </section>
  );
}

/**
 * The inline rules editor (3R, ux-review §6.1): compact rows that read as a list and edit in place,
 * autosave, Undo. Applies-to and the Mistakes tag show only when they differ from the default and
 * change from the row's menu. Replaces the draft → publish → diff flow; every change is a core op.
 */
export function RulesEditor({ entry, initialStatus }: { entry: ModelEntry; initialStatus?: SaveStatus }) {
  const model = entry.model;
  const edit = useEditor(model.id);
  const status = useModels((s) => s.status[model.id] ?? "saved");
  const problemText = useModels((s) => s.problem[model.id]);
  const setStatus = useModels((s) => s.setStatus);
  const retry = useModels((s) => s.retry);
  const undoLast = useModels((s) => s.undoLast);
  const canUndo = useModels((s) => (s.undo[model.id]?.length ?? 0) > 0);
  const lastChange = useModels((s) => s.undo[model.id]?.at(-1)?.label);
  const announcement = useModels((s) => s.announcement);
  const notice = useModels((s) => s.notice[model.id]);
  const setArchived = useModels((s) => s.setArchived);
  const { local } = useModelsBackend();
  const figures = useFigures();
  const [moved, setMoved] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const stats = useMemo(() => figures.rules(entry), [figures, entry]);

  useEffect(() => {
    if (initialStatus) setStatus(model.id, initialStatus);
  }, [initialStatus, model.id, setStatus]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z" || e.shiftKey) return;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      e.preventDefault();
      undoLast(model.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [model.id, undoLast]);

  const groups = activeGroups(model);
  const graded = groups.filter((g) => g.graded);
  // A rule archived itself, or inside an archived group: either way no longer in the model (Q-D).
  const archivedRules = model.groups.flatMap((g) => g.rules.filter((r) => r.archived || g.archived).map((r) => ({ r, g })));
  const archivedGroups = model.groups.filter((g) => g.archived);
  // The lab's failed state marks a rule as the change that didn't save.
  const failedRuleId = local && status === "failed" ? (groups[0]?.rules.find((r) => !r.archived)?.id ?? null) : null;
  const problem = status === "failed" || status === "conflict";
  const readOnly = model.archived || status === "conflict";

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-14 z-20 -mx-1 flex flex-col gap-2 bg-background/95 px-1 pb-2 pt-2 backdrop-blur md:top-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p role="status" aria-live="polite" className="flex items-center gap-2 type-label text-muted-foreground">
            {problem ? <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 text-ochre" /> : null}
            <span className={problem ? "text-foreground" : undefined}>{statusText(status, problemText)}</span>
            {notice && !problem ? (
              <span className="flex items-center gap-1.5 text-foreground">
                <AlertTriangle aria-hidden strokeWidth={1.5} className="size-4 text-ochre" /> {notice}
              </span>
            ) : null}
            <span className="sr-only">{moved || announcement}</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {status === "failed" ? (
              <Button variant="secondary" onClick={() => retry(model.id)}>
                <RotateCcw aria-hidden strokeWidth={1.5} /> Retry
              </Button>
            ) : null}
            {status === "conflict" ? (
              <Button variant="secondary" onClick={() => (local ? setStatus(model.id, "saved") : window.location.reload())}>
                Show the latest
              </Button>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="type-label text-muted-foreground">
              Pass mark {passMarkLabel(model.passMark, graded.length)}
              {figures.sampleNote ? ` · ${figures.sampleNote}` : ""}
              {local ? " · Lab: nothing is saved" : ""}
            </span>
            <Button variant="ghost" aria-expanded={showSettings} onClick={() => setShowSettings((s) => !s)}>
              <Settings2 aria-hidden strokeWidth={1.5} /> Model settings
            </Button>
            <Button variant="secondary" disabled={!canUndo || readOnly} title={canUndo ? `Undo: ${lastChange}` : undefined} onClick={() => undoLast(model.id)}>
              <Undo2 aria-hidden strokeWidth={1.5} /> Undo
              {canUndo ? <span className="sr-only">, {lastChange}</span> : null}
            </Button>
          </div>
        </div>
        <div className={cn("hidden items-start xl:grid", ROW_GRID, "px-4 type-label text-muted-foreground")} aria-hidden>
          <span />
          <span>Kind</span>
          <span>Rule</span>
          <span>Applies to · tag</span>
          <span className="text-right">Kept</span>
          <span className="text-right">Cost of missing</span>
          <span />
        </div>
      </div>

      {model.archived ? (
        <div role="note" className="card-surface flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="type-body">This model is archived, so its rules are read only. Past grades keep their rules.</p>
          <Button variant="secondary" onClick={() => setArchived(model.id, false)}>
            <RotateCcw aria-hidden strokeWidth={1.5} /> Restore to edit
          </Button>
        </div>
      ) : null}

      {/* Read only while archived, or after a conflict until the page is reloaded (0015 would refuse every edit). */}
      <fieldset disabled={readOnly} className="contents">
      {showSettings ? <ModelSettings model={model} /> : null}

      {groups.map((g, i) => (
        <GroupCard
          key={g.id}
          group={g}
          model={model}
          numeral={null}
          groupIndex={i}
          groupCount={groups.length}
          stats={stats}
          failedRuleId={failedRuleId}
          onMoved={setMoved}
        />
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          onClick={() => {
            const id = uid();
            edit({ op: "group.create", id, title: "New group", graded: false, beforeId: null }, "Group added.");
            focusSoon(`group-title-${id}`);
          }}
        >
          <Plus aria-hidden strokeWidth={1.5} /> Add group
        </Button>
        {archivedRules.length || archivedGroups.length ? (
          <Button variant="ghost" aria-expanded={showArchived} onClick={() => setShowArchived((s) => !s)}>
            {showArchived ? "Hide" : "Show"} archived ({archivedRules.length + archivedGroups.length})
          </Button>
        ) : null}
      </div>

      {showArchived ? (
        <section aria-labelledby="archived-rules" className="card-surface flex flex-col gap-2 p-5">
          <h2 id="archived-rules" className="type-card-title">
            Archived
          </h2>
          <p className="type-label text-muted-foreground">Archived rules keep their history on past trades. Restore puts them back where they were.</p>
          <ul className="flex flex-col">
            {archivedGroups.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                <span>Group: {g.title}</span>
                <Button variant="secondary" size="sm" onClick={() => edit({ op: "group.restore", id: g.id }, `${g.title} restored.`)}>
                  Restore
                </Button>
              </li>
            ))}
            {archivedRules.map(({ r, g }) => (
              <li key={r.id} className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-b-0">
                <span className="min-w-0">
                  {stats.get(r.id)?.lastText ?? r.text} <span className="type-label text-muted-foreground">· {g.title} · no longer in the model</span>
                </span>
                {/* Its history on past grades, read from their snapshots (Q-D). */}
                {stats.get(r.id)?.applied ? (
                  <span className="flex shrink-0 items-center gap-3">
                    <KeptCell stats={stats.get(r.id)} kind={r.kind} />
                    <CostCell stats={stats.get(r.id)} />
                  </span>
                ) : null}
                {/* A rule in an archived group comes back with its group. */}
                {g.archived ? null : (
                  <Button variant="secondary" size="sm" onClick={() => edit({ op: "rule.restore", id: r.id }, "Rule restored.")}>
                    Restore
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      </fieldset>
    </div>
  );
}
