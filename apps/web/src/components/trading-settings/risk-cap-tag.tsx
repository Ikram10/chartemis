"use client";

import { useId, useState, useTransition } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { SaveReviewResult } from "@/lib/grading/actions";

const NONE = "none";

/**
 * Settings → Risk: the Mistakes tag a risk above your cap adds when a trade is graded (Q120). The
 * cap never blocks saving a grade; this tag records it. None by default (the London/NY FX setup
 * names no such tag).
 */
export function RiskCapTagPicker({
  options,
  current,
  hasSettings,
  capOn,
  save,
}: {
  options: readonly { readonly id: string; readonly label: string }[];
  current: string | null;
  hasSettings: boolean;
  /** Risk per trade is set: without a cap there is nothing to be above. */
  capOn: boolean;
  save: (chosen: string | null) => Promise<SaveReviewResult>;
}) {
  const id = useId();
  const [value, setValue] = useState(current ?? NONE);
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const items = [{ value: NONE, label: "None" }, ...options.map((o) => ({ value: o.id, label: o.label }))];
  return (
    <section aria-labelledby={`${id}-title`} className="card-surface flex flex-col gap-3 p-5">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="type-card-title">
          Tag for a risk above your cap
        </h2>
        <p className="type-label text-muted-foreground">
          When a graded trade risked more than your cap, this Mistakes tag is added. It never stops a grade from saving.
        </p>
      </div>
      {!hasSettings ? (
        <p className="type-label text-muted-foreground">Save your risk rules above first.</p>
      ) : !capOn ? (
        <p className="type-label text-muted-foreground">Set Risk per trade above first: without a cap there is nothing to be above.</p>
      ) : !options.length ? (
        <p className="type-label text-muted-foreground">Your Mistakes category has no tags yet. Add one in Settings → Tags.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor={id} className="sr-only">
            Tag for a risk above your cap
          </label>
          <div className="w-72">
            <Select
              items={items}
              value={value}
              disabled={pending}
              onValueChange={(v) => {
                if (!v || v === value) return;
                const previous = value;
                setValue(v);
                setStatus("Saving…");
                start(async () => {
                  const res = await save(v === NONE ? null : v);
                  if (res.ok) setStatus("Saved.");
                  else {
                    setValue(previous);
                    setStatus(res.message);
                  }
                });
              }}
            >
              <SelectTrigger id={id} className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map((i) => (
                  <SelectItem key={i.value} value={i.value}>
                    {i.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p role="status" className="type-label text-muted-foreground">
            {status}
          </p>
        </div>
      )}
    </section>
  );
}
