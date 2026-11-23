"use client";

import { TriangleAlert } from "lucide-react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatUsd, MASK, useViewMode } from "@/lib/view-mode";
import type { FormIssue } from "@/lab/settings-data";

/** Invalid fields are ochre (Q27 practice): crimson stays for rule breaks. */
export const invalidClass = "aria-invalid:border-ochre aria-invalid:ring-ochre/20";

/** The settings forms say this once instead of naming build phases. */
export const LAB_NOTE = "Lab preview: nothing is saved.";

type Describable = { "aria-describedby"?: string; "aria-invalid"?: boolean };

/**
 * A labelled field. It links its single control to the issue (or else the hint) with
 * aria-describedby and marks it aria-invalid on an error, so every form gets the same wiring.
 */
export function Field({ id, label, children, issue, hint, className }: { id: string; label: string; children: ReactElement<Describable>; issue?: FormIssue; hint?: ReactNode; className?: string }) {
  const issueId = `${id}-issue`;
  const hintId = `${id}-hint`;
  const describedBy = issue ? issueId : hint ? hintId : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        "aria-describedby": describedBy,
        "aria-invalid": issue?.level === "error" ? true : children.props["aria-invalid"],
      })
    : children;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="type-label text-muted-foreground">
        {label}
      </label>
      {control}
      {issue ? (
        <span id={issueId} className="type-label inline-flex items-center gap-1 text-ochre">
          <TriangleAlert aria-hidden strokeWidth={2} className="size-3" />
          {issue.level === "warning" ? "Check: " : ""}
          {issue.message}
        </span>
      ) : hint ? (
        <span id={hintId} className="type-label text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function Pick<T extends string>({
  id,
  value,
  options,
  onChange,
  label,
  invalid,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
}: {
  id: string;
  value: T | "";
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  label?: string;
  invalid?: boolean;
} & Describable) {
  return (
    <Select items={options.map((o) => ({ value: o.value, label: o.label }))} value={value || null} onValueChange={(v) => v && onChange(v as T)}>
      <SelectTrigger id={id} aria-label={label} aria-describedby={describedBy} aria-invalid={invalid || ariaInvalid || undefined} className={cn("h-9 w-full", invalidClass)}>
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

export const usePrivacy = () => useViewMode((s) => s.mode) === "privacy";

/** A money amount in the account currency, masked in privacy (Q49). */
export function Money({ usd, className }: { usd: number; className?: string }) {
  const hidden = usePrivacy();
  return <span className={cn("tabular-nums", className)}>{hidden ? MASK : formatUsd(usd, { signed: false })}</span>;
}

/** A money input: in privacy it shows the mask, read only, so a balance never appears on screen (Q49). */
export function MoneyInput({ id, value, onChange, ...rest }: { id: string; value: number | null; onChange: (v: number) => void } & Describable) {
  const hidden = usePrivacy();
  if (hidden) return <Input id={id} readOnly value={MASK} {...rest} className="h-9 tabular-nums" />;
  return (
    <div className="relative">
      <span aria-hidden className="type-body pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">
        $
      </span>
      <Input
        id={id}
        inputMode="decimal"
        defaultValue={value === null || Number.isNaN(value) || value === 0 ? "" : value.toLocaleString("en-US")}
        onChange={(e) => onChange(e.target.value.trim() === "" ? NaN : Number(e.target.value.replace(/,/g, "")))}
        {...rest}
        className={cn("h-9 pl-6 tabular-nums", invalidClass)}
      />
    </div>
  );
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
