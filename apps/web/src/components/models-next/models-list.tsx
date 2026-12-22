"use client";

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { activeRules } from "@chartemis/core";
import { ArrowDown, ArrowUp, ChevronDown, GripVertical, MoreVertical, Plus, Trash2 } from "lucide-react";
import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { InfoTip } from "@/components/info-tip";
import { isSmallSample } from "@/components/sample-size";
import { SegmentedControl } from "@/components/segmented-control";
import { EmptyState } from "@/components/states";
import { AmountText, pct, ratio } from "@/components/reports/stat-parts";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { NextModelIcon, plural } from "./shared";
import { useFigures, useModels, useModelsBackend, type CreateFrom, type ModelEntry } from "./store";

/** Creates a model and opens its rules. */
function useStart() {
  const router = useRouter();
  const { basePath } = useModelsBackend();
  const addModel = useModels((s) => s.addModel);
  return async (from: CreateFrom) => {
    const result = await addModel(from);
    if (result.ok) router.push(`${basePath}/${result.slug}/rules` as Route);
  };
}

/** "New model ▾": Blank · Duplicate… · From template ▸ (3R spec, ux-review §6.1). */
export function NewModelMenu() {
  const start = useStart();
  const { basePath } = useModelsBackend();
  const templates = useModels((s) => s.templates);
  const all = useModels((s) => s.entries);
  const models = all.filter((m) => !m.model.archived);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button />}>
        <Plus aria-hidden strokeWidth={1.5} /> New model <ChevronDown aria-hidden strokeWidth={1.5} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem onClick={() => void start({ kind: "blank" })}>Blank model</DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>From template</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-56">
            {templates.map((t) => (
              <DropdownMenuItem key={t.key} onClick={() => void start({ kind: "template", key: t.key })}>
                <NextModelIcon templateKey={t.key} /> {t.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger disabled={!models.length}>Duplicate</DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-56">
            {models.map((m) => (
              <DropdownMenuItem key={m.model.id} onClick={() => void start({ kind: "duplicate", id: m.model.id })}>
                {m.model.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href={`${basePath}/new` as Route} />}>Compare templates…</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Row({
  m,
  index,
  count,
  onMove,
  onArchived,
  onDelete,
}: {
  m: ModelEntry;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
  onArchived: (id: string) => void;
  onDelete: (m: ModelEntry) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: m.model.id, disabled: m.model.archived });
  const setArchived = useModels((s) => s.setArchived);
  const start = useStart();
  const { basePath } = useModelsBackend();
  const figures = useFigures();
  const f = figures.model(m);
  const rules = activeRules(m.model).filter(({ rule }) => rule.kind !== "info").length;
  const muted = f ? isSmallSample(f.stats.trades) : false;
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn("grid grid-cols-[2rem_minmax(12rem,28rem)_repeat(5,6.5rem)_2.5rem] items-center gap-2 border-b border-border px-2 py-2 text-[13px] last:border-b-0", isDragging && "relative z-10 bg-raised")}
    >
      {m.model.archived ? (
        <span />
      ) : (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${m.model.name}. Space to pick up, arrows to move.`}
          onKeyDown={(e) => {
            if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
              e.preventDefault();
              onMove(index, index + (e.key === "ArrowUp" ? -1 : 1));
              return;
            }
            listeners?.onKeyDown?.(e);
          }}
          className="inline-flex size-8 cursor-grab items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical aria-hidden strokeWidth={1.5} className="size-4" />
        </button>
      )}
      <Link href={`${basePath}/${m.slug}` as Route} className="flex min-w-0 items-center gap-2 text-sm font-medium underline-offset-4 hover:underline">
        <NextModelIcon templateKey={m.templateKey} />
        <span className="truncate">{m.model.name}</span>
      </Link>
      <span className="text-right tabular-nums">{rules}</span>
      <span className="text-right tabular-nums">{f ? f.stats.trades : "—"}</span>
      <span className="text-right">{f ? <AmountText amount={f.stats.net} muted={muted} rOnly={figures.rOnly} /> : "—"}</span>
      <span className={cn("text-right tabular-nums", muted && "text-muted-foreground")}>{f ? ratio(f.stats.profitFactor) : "—"}</span>
      <span className={cn("text-right tabular-nums", f && isSmallSample(f.discipline.graded) && "text-muted-foreground")}>{f ? pct(f.discipline.score) : "—"}</span>
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`${m.model.name} actions`} className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring">
          <MoreVertical aria-hidden strokeWidth={1.5} className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {m.model.archived ? (
            <>
              <DropdownMenuItem onClick={() => setArchived(m.model.id, false)}>Restore</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => onDelete(m)}>
                <Trash2 aria-hidden strokeWidth={1.5} /> Delete…
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem render={<Link href={`${basePath}/${m.slug}/rules` as Route} />}>Edit rules</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void start({ kind: "duplicate", id: m.model.id })}>Duplicate</DropdownMenuItem>
              <DropdownMenuItem disabled={index === 0} onClick={() => onMove(index, index - 1)}>
                <ArrowUp aria-hidden strokeWidth={1.5} /> Move up
              </DropdownMenuItem>
              <DropdownMenuItem disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
                <ArrowDown aria-hidden strokeWidth={1.5} /> Move down
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  setArchived(m.model.id, true);
                  onArchived(m.model.id);
                }}
              >
                Archive
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

/**
 * Your models (3R): as many as you like, in your order. Figures come from the fixture month for
 * models made from a template; a model you built has no graded trades yet, so it shows "—".
 */
export function NextModelsList() {
  const [view, setView] = useState<"active" | "archived">("active");
  const all = useModels((s) => s.entries);
  const reorder = useModels((s) => s.reorder);
  const announcement = useModels((s) => s.announcement);
  const setArchived = useModels((s) => s.setArchived);
  const removeModel = useModels((s) => s.removeModel);
  const { local } = useModelsBackend();
  const { sampleNote } = useFigures();
  const [moved, setMoved] = useState("");
  const [archived, setArchivedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ModelEntry | null>(null);
  const rows = all.filter((m) => m.model.archived === (view === "archived"));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length) return;
    const ids = arrayMove(rows.map((r) => r.model.id), from, to);
    reorder(ids);
    setMoved(`${rows[from]!.model.name} moved to position ${to + 1} of ${rows.length}.`);
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = rows.map((r) => r.model.id);
    move(ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
  };

  return (
    <section aria-labelledby="next-models" className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="next-models" className="type-card-title">
            Your models
          </h2>
          <p className="type-label text-muted-foreground">
            Drag to reorder.{" "}
            {sampleNote ? "Figures are from the fixture month; a model you build fills in from its first graded trade." : "Figures fill in from each model's first graded trade."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SegmentedControl
            label="Show"
            value={view}
            onValueChange={setView}
            options={[
              { value: "active", label: "Active" },
              { value: "archived", label: `Archived${all.some((m) => m.model.archived) ? ` (${all.filter((m) => m.model.archived).length})` : ""}` },
            ]}
          />
          <NewModelMenu />
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState
          title={view === "active" ? "No models yet" : "No archived models"}
          description={view === "active" ? "Start from a template or a blank model." : "Archived models keep their trades and history and can be restored."}
        />
      ) : (
        <div className="overflow-x-auto">
          <div role="presentation" className="grid min-w-[52rem] grid-cols-[2rem_minmax(12rem,28rem)_repeat(5,6.5rem)_2.5rem] gap-2 border-b border-border px-2 pb-2 type-label text-muted-foreground">
            <span />
            <span>Model</span>
            <span className="text-right">Rules</span>
            <span className="text-right">Trades</span>
            <span className="text-right">Net result</span>
            <span className="text-right">Profit factor</span>
            <span className="text-right">Discipline</span>
            <span />
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={rows.map((r) => r.model.id)} strategy={verticalListSortingStrategy}>
              <ul aria-label={view === "active" ? "Active models" : "Archived models"} className="min-w-[52rem]">
                {rows.map((m, i) => (
                  <Row key={m.model.id} m={m} index={i} count={rows.length} onMove={move} onArchived={setArchivedId} onDelete={setDeleting} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        </div>
      )}
      <div className="flex items-center gap-2">
        <p role="status" className="type-label text-muted-foreground">
          {moved || announcement}
        </p>
        {archived && all.find((x) => x.model.id === archived)?.model.archived ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setArchived(archived, false);
              setArchivedId(null);
            }}
          >
            Undo archive
          </Button>
        ) : null}
      </div>
      <p className="type-label flex items-center gap-1.5 text-muted-foreground">
        {plural(rows.length, "model")}
        {local ? " · Lab preview: nothing is saved." : ""}
        <InfoTip label="About these figures" text="Figures under 10 trades are greyed: a small sample can mislead." />
      </p>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete &quot;{deleting?.model.name}&quot;?</DialogTitle>
            <DialogDescription>Its groups and rules are removed for good. This can&apos;t be undone. Trades keep their grades, because each stores the rules it was graded on. Keep it archived if you may want it back.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose render={<Button variant="secondary" />}>Keep it archived</DialogClose>
            <Button
              variant="outline"
              onClick={() => {
                if (!deleting) return;
                const id = deleting.model.id;
                setDeleting(null);
                void removeModel(id);
              }}
            >
              <Trash2 aria-hidden strokeWidth={1.5} /> Delete the model
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
