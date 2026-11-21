"use client";

import { TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, useViewMode } from "@/lib/view-mode";
import type { FormIssue } from "@/lab/settings-data";

/** Invalid fields are ochre (Q27 practice): crimson stays for rule breaks. */
export const invalidClass = "aria-invalid:border-ochre aria-invalid:ring-ochre/20";

export function Field({ id, label, children, issue, hint, className }: { id: string; label: string; children: ReactNode; issue?: FormIssue; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="type-label text-muted-foreground">
        {label}
      </label>
      {children}
      {issue ? (
        <span id={`${id}-issue`} className="type-label inline-flex items-center gap-1 text-ochre">
          <TriangleAlert aria-hidden strokeWidth={2} className="size-3" />
          {issue.level === "warning" ? "Check: " : ""}
          {issue.message}
        </span>
      ) : hint ? (
        <span className="type-label text-muted-foreground">{hint}</span>
      ) : null}
    </div>
  );
}

export function Pick<T extends string>({ id, value, options, onChange, label, invalid }: { id: string; value: T | ""; options: readonly { value: T; label: string }[]; onChange: (v: T) => void; label?: string; invalid?: boolean }) {
  return (
    <Select items={options.map((o) => ({ value: o.value, label: o.label }))} value={value || null} onValueChange={(v) => v && onChange(v as T)}>
      <SelectTrigger id={id} aria-label={label} aria-invalid={invalid || undefined} className={cn("h-9 w-full", invalidClass)}>
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A money amount in the account currency, masked in privacy (Q49). */
export function Money({ usd, className }: { usd: number; className?: string }) {
  const hidden = useViewMode((s) => s.mode) === "privacy";
  return <span className={cn("tabular-nums", className)}>{hidden ? MASK : formatUsd(usd, { signed: false })}</span>;
}

export function Section({ id, title, description, children, action }: { id: string; title: string; description?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="card-surface flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={id} className="type-card-title">
            {title}
          </h2>
          {description ? <p className="type-body text-muted-foreground">{description}</p> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
