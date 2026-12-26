"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { compose, filled, isHeadingLine, lineFields, lineHeadings, parseTemplate, readValues, stripLeadingEmoji, type FillValues } from "@/lib/journal/fill-in";
import { cn } from "@/lib/utils";

/**
 * Today's plan from your day template as a fill-in form (V1.1 P1-8): each `[hint]` is a field, so you
 * type the levels and the bias without the brackets and emoji in the way. Saved as plain text in the
 * template's shape. "Edit as text" gives the whole plan to write freely; a plan that has left the
 * template's shape opens as text.
 */
export function FillInPlan({
  template,
  plan,
  onChange,
  disabled,
  busy,
  aligned = false,
}: {
  template: { readonly name: string; readonly body: string };
  plan: string;
  onChange: (plan: string) => void;
  disabled: boolean;
  busy: boolean;
  /** Premium Today: labels in a left column, fields in the right one. */
  aligned?: boolean;
}) {
  const lines = useMemo(() => parseTemplate(template.body), [template.body]);
  const headings = useMemo(() => lineHeadings(lines), [lines]);
  const values = useMemo(() => readValues(lines, plan), [lines, plan]);
  const [asText, setAsText] = useState(false);
  const text = asText || values === null;

  const set = (i: number, n: number, v: string) => {
    const next: FillValues = values!.map((row) => [...row]);
    next[i]![n] = v;
    onChange(compose(lines, next));
  };

  const count = values ? filled(values) : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="type-label text-muted-foreground">
          {text ? "Written as text" : `From your ${template.name}`}
          {!text && count ? <span className="tabular-nums"> · {count.done} of {count.total} filled</span> : null}
        </p>
        {values !== null ? (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setAsText((v) => !v)} disabled={disabled}>
            {text ? "Back to the form" : "Edit as text"}
          </Button>
        ) : null}
      </div>
      {text ? (
        <Textarea
          aria-label="Today's plan"
          value={plan}
          onChange={(e) => onChange(e.currentTarget.value)}
          disabled={disabled}
          aria-busy={busy}
          maxLength={20_000}
          className={cn("max-h-[75vh] leading-relaxed [field-sizing:content]", aligned ? "min-h-60" : "min-h-[560px]")}
        />
      ) : (
        <div role="group" aria-label="Today's plan" className={cn("flex flex-col", aligned ? "@container/plan gap-2" : "gap-1.5")}>
          {lines.map((l, i) => {
            if (aligned) {
              const plain = stripLeadingEmoji(l.parts.map((p) => ("text" in p ? p.text : "")).join("")).replace(/^-\s*/, "").trim();
              if (!l.blanks) return !plain ? null : isHeadingLine(l) ? <h3 key={i} className="type-body mt-3 border-t border-hairline pt-4 font-semibold">{plain}</h3> : <p key={i} className="type-label text-muted-foreground">{plain}</p>;
              const row = lineFields(l);
              return (
                <div key={i} className="grid grid-cols-1 gap-x-4 gap-y-1 @min-[560px]/plan:grid-cols-[9.5rem_minmax(0,1fr)]">
                  <span className="type-label text-muted-foreground @min-[560px]/plan:pt-2.5">{row.label}</span>
                  <div className="flex min-w-0 flex-wrap items-start gap-x-2 gap-y-2">
                    {row.fields.map((f, n) => (
                      // A long hint asks for more room, so it takes its own line instead of wrapping in a narrow box.
                      <span key={n} className="flex min-w-0 max-w-full flex-1 items-start gap-2" style={{ flexBasis: `${Math.min(34, Math.max(9, (f.before.length + f.hint.length) * 0.5))}rem` }}>
                        {f.before ? <span className="type-label shrink-0 pt-2.5 text-muted-foreground">{f.before}</span> : null}
                        <textarea
                          rows={1}
                          value={values![i]![n] ?? ""}
                          onChange={(e) => set(i, n, e.currentTarget.value.replace(/\r?\n/g, " "))}
                          disabled={disabled}
                          placeholder={f.hint}
                          title={f.hint}
                          aria-label={[headings[i] ? stripLeadingEmoji(headings[i]!) : "", row.label, f.hint].filter(Boolean).join(" · ")}
                          maxLength={500}
                          className="min-h-11 w-full min-w-0 resize-none rounded-lg border border-(--control-border) bg-surface px-3 py-2 text-base leading-5 outline-none [field-sizing:content] placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring disabled:opacity-60 md:min-h-8 md:py-[5px] md:text-sm"
                        />
                      </span>
                    ))}
                    {row.after ? <span className="type-label basis-full text-muted-foreground">{row.after}</span> : null}
                  </div>
                </div>
              );
            }
            if (!l.blanks) {
              const t = stripLeadingEmoji(l.parts.map((p) => ("text" in p ? p.text : "")).join(""));
              if (!t.trim()) return <div key={i} aria-hidden className="h-2" />;
              return (
                <p key={i} className={cn(isHeadingLine(l) ? "type-body pt-1 font-semibold" : "type-label text-muted-foreground")}>
                  {t}
                </p>
              );
            }
            let n = 0;
            const lead = l.parts[0] && "text" in l.parts[0] ? stripLeadingEmoji(l.parts[0].text.replace(/^-\s*/, "")).replace(/[:\s]+$/, "") : "";
            return (
              <div key={i} className="type-body flex flex-wrap items-start gap-x-1.5 gap-y-1">
                {l.parts.map((p, k) => {
                  if ("text" in p) {
                    // A "- " item marker reads as noise in a form; the label is enough.
                    const raw = k === 0 ? stripLeadingEmoji(p.text.replace(/^-\s*/, "")) : p.text;
                    const shown = raw.trim();
                    return shown ? <span key={k} className="pt-1.5 text-muted-foreground">{shown}</span> : null;
                  }
                  const at = n++;
                  return (
                    <textarea
                      key={k}
                      rows={1}
                      value={values![i]![at] ?? ""}
                      onChange={(e) => set(i, at, e.currentTarget.value.replace(/\r?\n/g, " "))}
                      disabled={disabled}
                      placeholder={p.hint}
                      title={p.hint}
                      aria-label={[headings[i] ? stripLeadingEmoji(headings[i]!) : "", lead, p.hint].filter(Boolean).join(" · ")}
                      maxLength={500}
                      className="min-h-8 min-w-44 flex-1 resize-none rounded-md border border-(--control-border) bg-surface px-2 py-1.5 text-sm leading-snug outline-none [field-sizing:content] placeholder:text-muted-foreground/70 focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring disabled:opacity-60"
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
