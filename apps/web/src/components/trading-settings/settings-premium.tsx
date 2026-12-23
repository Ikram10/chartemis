"use client";

import type { ReactNode } from "react";
import { InfoTip } from "@/components/info-tip";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Issues } from "./parts";

/** Field heights of the premium Settings pages: 38px on a desktop, 44px with 16px text on a phone or a coarse pointer. */
export const FIELD = "h-[38px] max-sm:h-11 max-sm:text-base pointer-coarse:h-11 pointer-coarse:text-base";

/** The form beside a 320px rail from 984px of content, as on premium Risk; the rail follows it below that. */
export function FormAndRail({ name, form, rail }: { name: string; form: ReactNode; rail: ReactNode }) {
  return (
    <div className="@container/pair sm:pointer-fine:[&_[data-slot=select-trigger]]:h-[38px]" data-settings-preview={name}>
      <div className="grid grid-cols-1 items-start gap-6 @min-[984px]/pair:grid-cols-[minmax(0,46rem)_20rem] @min-[984px]/pair:justify-center">
        <div data-settings-form className="@container/form flex min-w-0 flex-col gap-4">{form}</div>
        <div data-settings-rail className="flex min-w-0 flex-col gap-4">{rail}</div>
      </div>
    </div>
  );
}

export function Panel({ id, title, tip, aside, children }: { id: string; title: string; tip?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card-surface flex min-w-0 flex-col gap-3 p-5">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-3">
        <h2 id={id} className="type-card-title flex items-center gap-1.5">
          {title}
          {tip ? <InfoTip label={`About ${title.toLowerCase()}`} text={tip} /> : null}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * One rule in a 60px row: what it is on the left, its value, then its switch on the right. In a
 * narrow form the value drops under the label and the switch stays beside it.
 */
export function SettingRow({
  id,
  title,
  description,
  on,
  onToggle,
  issues,
  issuesId,
  disabled,
  children,
}: {
  /** The switch's id; the label points at it. */
  id: string;
  title: string;
  description?: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  issues: readonly string[];
  /** The id a field in the row names in `aria-describedby`. */
  issuesId?: string;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <li data-tap-group className="border-b border-hairline py-2 last:border-b-0">
      <div
        className={cn(
          "grid min-h-[60px] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2",
          children
            ? "[grid-template-areas:'label_switch'_'field_field'] @min-[600px]/form:grid-cols-[minmax(0,1fr)_auto_auto] @min-[600px]/form:[grid-template-areas:'label_field_switch']"
            : "[grid-template-areas:'label_switch']",
        )}
      >
        <div className="flex min-w-0 flex-col gap-0.5 [grid-area:label]">
          <label id={`${id}-label`} htmlFor={id} className={cn("type-body font-medium", on ? "text-foreground" : "text-muted-foreground")}>
            {title}
          </label>
          {description ? <span className="type-label text-muted-foreground">{description}</span> : null}
        </div>
        {children ? <div className="min-w-0 [grid-area:field]">{children}</div> : null}
        <div className="flex size-11 items-center justify-end [grid-area:switch]">
          {/* Named outright: while a streamed page briefly holds two copies, "htmlFor" can find the other one. */}
          <Switch id={id} aria-labelledby={`${id}-label`} checked={on} onCheckedChange={onToggle} disabled={disabled} />
        </div>
      </div>
      <Issues id={issuesId ?? `${id}-issues`} messages={issues} />
    </li>
  );
}
