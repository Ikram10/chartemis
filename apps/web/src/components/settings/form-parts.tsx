"use client";

import { TriangleAlert } from "lucide-react";
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { formatMoney, MASK, useViewMode } from "@/lib/view-mode";
import { parseDecimal, type FormIssue } from "@/lib/accounts/model";

/** Invalid fields are ochre (Q27 practice): crimson stays for rule breaks. */

/** The settings forms say this once instead of naming build phases. */
export const LAB_NOTE = "Lab preview: nothing is saved.";

type Describable = { "aria-describedby"?: string; "aria-invalid"?: boolean; "aria-required"?: boolean; "data-warning"?: boolean };

/**
 * A labelled field. It links its single control to the issue (or else the hint) with
 * aria-describedby and marks it aria-invalid on an error, so every form gets the same wiring.
 */
export function Field({ id, label, children, issue, hint, className, required }: { id: string; label: string; children: ReactElement<Describable>; issue?: FormIssue; hint?: ReactNode; className?: string; required?: boolean }) {
  const issueId = `${id}-issue`;
  const hintId = `${id}-hint`;
  const describedBy = issue ? issueId : hint ? hintId : undefined;
  const control = isValidElement(children)
    ? cloneElement(children, {
        "aria-describedby": describedBy,
        "aria-invalid": issue?.level === "error" ? true : children.props["aria-invalid"],
        "data-warning": issue?.level === "warning" ? true : undefined,
        "aria-required": required || undefined,
      })
    : children;
  return (
    <div className={cn("flex flex-col gap-1.5 [&_[data-warning=true]]:border-ochre", className)}>
      <span className="flex items-baseline gap-0.5">
        <label htmlFor={id} className="type-label text-muted-foreground">
          {label}
        </label>
        {/* Outside the label, so the field's name stays plain; aria-required carries it. */}
        {required ? (
          <span aria-hidden className="type-label text-muted-foreground">
            *
          </span>
        ) : null}
      </span>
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
  disabled,
  "aria-describedby": describedBy,
  "aria-invalid": ariaInvalid,
  "data-warning": warning,
  "aria-required": ariaRequired,
}: {
  id: string;
  value: T | "";
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  label?: string;
  invalid?: boolean;
  disabled?: boolean;
} & Describable) {
  return (
    <Select items={options.map((o) => ({ value: o.value, label: o.label }))} value={value || null} disabled={disabled} onValueChange={(v) => v && onChange(v as T)}>
      <SelectTrigger id={id} aria-label={label} aria-describedby={describedBy} aria-invalid={invalid || ariaInvalid || undefined} aria-required={ariaRequired} data-warning={warning} className="h-9 w-full data-[size=default]:h-9">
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
export function Money({ usd, symbol = "$", className }: { usd: number; symbol?: string; className?: string }) {
  const hidden = usePrivacy();
  return <span className={cn("tabular-nums", className)}>{hidden ? MASK : formatMoney(usd, symbol, { signed: false })}</span>;
}

/** A money input: in privacy it shows the mask, read only, so a balance never appears on screen (Q49). */
/**
 * A money input: in privacy it shows the mask, read only, so a balance never appears on screen (Q49).
 * `revealed` is for a new account, where the amounts are being typed and privacy has nothing to hide.
 */
export function MoneyInput({ id, value, onChange, symbol = "$", revealed = false, placeholder, ...rest }: { id: string; value: number | null; onChange: (v: number) => void; symbol?: string; revealed?: boolean; placeholder?: string } & Describable) {
  const hidden = usePrivacy() && !revealed;
  if (hidden) return <Input id={id} readOnly value={MASK} {...rest} className="h-9 tabular-nums" />;
  return (
    <div className="relative">
      <span aria-hidden className="type-body pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground">
        {symbol}
      </span>
      <Input
        id={id}
        inputMode="decimal"
        defaultValue={value === null || Number.isNaN(value) || value === 0 ? "" : value.toLocaleString("en-US")}
        onChange={(e) => onChange(parseDecimal(e.target.value, { thousands: true }))}
        placeholder={placeholder}
        {...rest}
        className="h-9 pl-6 tabular-nums"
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
