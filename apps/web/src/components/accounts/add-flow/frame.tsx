"use client";

import type { Route } from "next";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLeaveGuard } from "@/components/editing/editing";
import { cn } from "@/lib/utils";
import { FlowPreview } from "./preview";
import { ADVANCED_FIELDS, STEP_FIELDS, issuesFor, useFlow, useFlowBackend, useFlowStore, type FlowMode, type FlowStep } from "./store";

const TITLES: Readonly<Record<FlowStep, string>> = { blueprint: "Start from", size: "Size and basics", rules: "Rules" };

/** The steps in order for each mode: promoting starts from the account, so it skips the blueprint. */
export const STEPS: Readonly<Record<FlowMode, readonly FlowStep[]>> = { add: ["blueprint", "size", "rules"], promote: ["size", "rules"] };

/** A step's URL. */
export function stepHref(basePath: string, mode: FlowMode, step: FlowStep, fromId: string | null): Route {
  if (mode === "promote") return `${basePath}/accounts/${fromId}/promote${step === "rules" ? "/rules" : ""}` as Route;
  return `${basePath}/accounts/add${step === "blueprint" ? "" : `/${step}`}` as Route;
}

/** A field's control id in the flow, for focus and labels. */
export const fieldId = (field: string) => `flow-${field}`;

/**
 * One step of the flow: the step header, the step itself, the live preview beside the size and
 * rules steps, and Back / Continue (or Create on the last step).
 */
export function FlowFrame({ step, children }: { step: FlowStep; children: ReactNode }) {
  const router = useRouter();
  const store = useFlowStore();
  const backend = useFlowBackend();
  const mode = useFlow((s) => s.mode);
  const from = useFlow((s) => s.from);
  const chosen = useFlow((s) => s.chosen);
  const saving = useFlow((s) => s.saving);
  const problem = useFlow((s) => s.problem);
  const announcement = useFlow((s) => s.announcement);
  const created = useFlow((s) => s.created);
  const createdName = useFlow((s) => s.form.name.trim());
  const dirty = useFlow((s) => s.dirty);
  const createdNote = useRef<HTMLDivElement>(null);
  const hintId = `flow-hint-${step}`;
  const steps = STEPS[mode];
  const index = steps.indexOf(step);
  const prev = steps[index - 1];
  const next = steps[index + 1];
  const heading = useRef<HTMLHeadingElement>(null);
  const href = (s: FlowStep) => stepHref(backend.basePath, mode, s, from?.id ?? null);

  // Each step opens with focus on its heading, so a screen reader hears where it is; after a
  // refusal sent you here, on the field it was about.
  useEffect(() => {
    const pending = store.getState().takePendingFocus();
    if (pending && STEP_FIELDS[step].includes(pending)) requestAnimationFrame(() => document.getElementById(fieldId(pending))?.focus());
    else heading.current?.focus();
  }, [step, store]);

  // The size and rules steps need a starting point: with none chosen, go back to step 1.
  const noStart = mode === "add" && step !== "blueprint" && !chosen;
  useEffect(() => {
    if (noStart) router.replace(stepHref(backend.basePath, mode, "blueprint", null));
  }, [noStart, router, backend.basePath, mode]);

  // Leaving with typed details asks first: closing or reloading the tab, and any link out of the
  // flow (the sidebar, the Settings menu, Cancel). The flow's own step links never ask.
  const flowRoot = mode === "promote" ? `${backend.basePath}/accounts/${from?.id}/promote` : `${backend.basePath}/accounts/add`;
  useLeaveGuard(!backend.local && dirty && !created, {
    message: "The account isn't created yet. Leave and lose what you typed?",
    allow: (h) => h === flowRoot || h.startsWith(`${flowRoot}/`),
    back: false,
  });

  // After Create in the lab, focus moves to what happened.
  useEffect(() => {
    if (created) createdNote.current?.focus();
  }, [created]);

  /** Focus a field, opening "Show advanced" first when it is behind it. */
  const focusField = (field: string) => {
    if (ADVANCED_FIELDS.includes(field)) store.getState().setAdvanced(true);
    // After the advanced section renders.
    requestAnimationFrame(() => document.getElementById(fieldId(field))?.focus());
  };

  const focusFirstProblem = (s: FlowStep) => {
    const first = issuesFor(store.getState().form, s).find((i) => i.level === "error");
    if (first) focusField(first.field);
  };

  const onContinue = () => {
    if (!store.getState().check(step)) return focusFirstProblem(step);
    if (next) router.push(href(next));
  };

  const onCreate = async () => {
    const result = await store.getState().create(backend);
    if (!result.ok) {
      const field = result.field;
      // A problem on the earlier step sends you back to it.
      if (field && STEP_FIELDS.size.includes(field) && steps.includes("size") && step !== "size") router.push(href("size"));
      else if (field) {
        store.getState().takePendingFocus();
        focusField(field);
      }
      return;
    }
    // The account page says what happened and takes focus (the old account is named there after Promote).
    if (!backend.local) router.push(`${backend.basePath}/accounts/${result.id}?${mode === "promote" && from ? `promoted=${from.id}` : "created=1"}` as Route);
  };

  return (
    <div className="flex flex-col gap-6">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <div className="flex flex-col gap-2">
        <h2 ref={heading} tabIndex={-1} className="type-card-title outline-none">
          <span className="text-muted-foreground">
            {mode === "promote" && from ? `Promote ${from.name} · ` : ""}Step {index + 1} of {steps.length} ·{" "}
          </span>
          {TITLES[step]}
        </h2>
        <ol aria-label="Steps" className="flex gap-2">
          {steps.map((s, i) => (
            <li
              key={s}
              aria-current={s === step ? "step" : undefined}
              className={cn("h-1 w-12 rounded-full", s === step ? "bg-foreground" : i < index ? "bg-muted-foreground" : "ring-1 ring-[var(--control-border)] ring-inset")}
            >
              <span className="sr-only">
                {TITLES[s]}
                {i < index ? " (done)" : s === step ? " (current)" : ""}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {step === "blueprint" ? (
        children
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-6">{children}</div>
          <aside aria-label="Preview" className="lg:sticky lg:top-4">
            <FlowPreview />
          </aside>
        </div>
      )}

      {created && backend.local ? (
        <div ref={createdNote} tabIndex={-1} role="status" className="card-surface type-body flex flex-col gap-1 p-4 outline-none">
          <span className="font-medium">
            {mode === "promote" && from ? `${createdName} would be created and ${from.name} archived.` : `${createdName} would be created.`}
          </span>
          <span className="type-label text-muted-foreground">Lab preview: nothing is saved. In the app, this opens the new account.</span>
        </div>
      ) : null}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <div>
          {prev ? (
            <Link href={href(prev)} className={buttonVariants({ variant: "secondary" })}>
              Back
            </Link>
          ) : (
            <Link href={(mode === "promote" && from ? `${backend.basePath}/accounts/${from.id}` : `${backend.basePath}/accounts`) as Route} className={buttonVariants({ variant: "secondary" })}>
              Cancel
            </Link>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {problem ? (
            <span role="alert" className="type-label text-warn">
              {problem}
            </span>
          ) : null}
          {step === "blueprint" && !chosen ? (
            <span id={hintId} className="type-label text-muted-foreground">
              Choose where to start.
            </span>
          ) : null}
          {next ? (
            <Button onClick={onContinue} disabled={step === "blueprint" && !chosen} aria-describedby={step === "blueprint" && !chosen ? hintId : undefined}>
              Continue
            </Button>
          ) : (
            <Button onClick={() => void onCreate()} disabled={saving || !!created}>
              {saving ? "Creating…" : created ? "Created" : mode === "promote" ? "Create and archive the old account" : "Create account"}
            </Button>
          )}
        </div>
      </footer>
      {mode === "promote" && !next ? <p className="type-label -mt-3 text-right text-muted-foreground">The old account is archived, not deleted: you can restore it.</p> : null}
    </div>
  );
}
