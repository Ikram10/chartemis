"use client";

import { BOOKMARK_LIMITS, BOOKMARK_TIMEFRAMES, bookmarkFromForm, type BacktestBookmark, type BookmarkForm, type BookmarkProblemKey } from "@chartemis/core";
import { Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type BookmarkSaveResult = { readonly ok: true } | { readonly ok: false; readonly message: string };

/** Which field each problem belongs to (where Save moves focus). */
const FIELD_OF: Record<BookmarkProblemKey, string> = {
  at: "time",
  atSkipped: "time",
  zone: "time",
  symbol: "symbol",
  timeframe: "timeframe",
  chartUrl: "chartUrl",
  skippedCount: "skipped",
  skippedAt: "skipped",
  skippedNote: "skipped",
  next: "next",
  openEntry: "openEntry",
  openPlan: "openPlan",
  size: "next",
};

export const zoneName = (z: string) => (z === "UTC" ? "UTC" : (z.split("/").pop() ?? z).replace(/_/g, " "));

const toggle = (on: boolean) =>
  cn(
    "type-label inline-flex h-10 items-center md:h-8 rounded-md px-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "bg-raised font-medium text-foreground ring-1 ring-input" : "text-muted-foreground ring-1 ring-input hover:text-foreground",
  );

/**
 * The bookmark's Edit form (N06, #181), opened in place under the strip. Save is explicit (R3); Esc or
 * Cancel closes it with nothing saved. Times are market times in the session's chart zone, named
 * beside them. Problems show under their fields once Save is pressed, and focus moves to the first.
 */
export function BookmarkEditor({
  initial,
  instruments,
  onSave,
  onCancel,
}: {
  initial: BookmarkForm;
  instruments: readonly { readonly symbol: string; readonly label: string }[];
  onSave: (b: BacktestBookmark) => Promise<BookmarkSaveResult>;
  onCancel: () => void;
}) {
  const id = useId();
  const [f, setF] = useState<BookmarkForm>(initial);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const root = useRef<HTMLFormElement>(null);
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const sel = focusNext.current;
    if (!sel) return;
    focusNext.current = null;
    // A problem focuses the first marked input in the form's order (a skipped line's own field), else its field.
    const problem = sel.startsWith("problem:");
    const el = (problem ? root.current?.querySelector('input[aria-invalid="true"], button[aria-invalid="true"]') : null) ?? root.current?.querySelector(problem ? sel.slice(8) : sel);
    (el as HTMLElement | null)?.focus();
  });
  useEffect(() => {
    (root.current?.querySelector('[data-field="date"]') as HTMLElement | null)?.focus();
  }, []);

  const symbols = instruments.map((i) => i.symbol);
  const { bookmark, problems } = bookmarkFromForm(f, symbols);
  const shown = (k: BookmarkProblemKey) => (tried ? problems[k] : undefined);
  const set = <K extends keyof BookmarkForm>(k: K, v: BookmarkForm[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setFailed(null);
  };
  const setSkipped = (n: number, k: "time" | "note", v: string) => set("skipped", f.skipped.map((s, i) => (i === n ? { ...s, [k]: v } : s)));
  const err = (k: BookmarkProblemKey) => `${id}-${k}-problem`;
  const problem = (k: BookmarkProblemKey) =>
    shown(k) ? (
      <p id={err(k)} className="type-label text-warn">
        {shown(k)}
      </p>
    ) : null;
  const described = (...ks: BookmarkProblemKey[]) => ks.filter((k) => shown(k)).map(err).join(" ") || undefined;

  const submit = async () => {
    setTried(true);
    const first = (Object.keys(problems) as BookmarkProblemKey[])[0];
    if (first) {
      // The first marked input (in the form's order); else the problem's field.
      focusNext.current = `problem:[data-field="${FIELD_OF[first]}"]`;
      setF((x) => ({ ...x }));
      return;
    }
    setBusy(true);
    const res = await onSave(bookmark).catch(() => ({ ok: false as const, message: "Couldn't reach the server. Nothing was saved; try again." }));
    setBusy(false);
    if (!res.ok) setFailed(res.message);
  };

  const inList = (BOOKMARK_TIMEFRAMES as readonly string[]).includes(f.timeframe.trim().toUpperCase());

  return (
    <form
      ref={root}
      aria-label="Edit bookmark"
      noValidate
      aria-busy={busy || undefined}
      className="flex flex-col gap-4 border-t border-border pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        const t = e.target as HTMLElement;
        if (e.key === "Escape" && !t.closest('[role="listbox"],[role="combobox"]')) {
          e.preventDefault();
          onCancel();
        }
      }}
    >
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-date`} className="type-label text-muted-foreground">
            Market date
          </label>
          <Input id={`${id}-date`} data-field="date" type="date" value={f.date} onChange={(e) => set("date", e.target.value)} aria-invalid={shown("at") ? true : undefined} aria-describedby={described("at")} className="h-9 w-40" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-time`} className="type-label text-muted-foreground">
            {`Time (${zoneName(f.zone)})`}
          </label>
          <Input id={`${id}-time`} data-field="time" inputMode="numeric" placeholder="HH:MM" value={f.time} onChange={(e) => set("time", e.target.value)} aria-invalid={shown("at") ? true : undefined} aria-describedby={described("at", "zone")} className="h-9 w-24 tabular-nums" />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-symbol`} className="type-label text-muted-foreground">
            Pair
          </label>
          <Select items={instruments.map((i) => ({ value: i.symbol, label: i.label }))} value={f.symbol || undefined} onValueChange={(x) => set("symbol", typeof x === "string" ? x : "")}>
            <SelectTrigger id={`${id}-symbol`} data-field="symbol" className="h-9 w-36" aria-invalid={shown("symbol") ? true : undefined} aria-describedby={described("symbol")}>
              <SelectValue placeholder="Pick a pair" />
            </SelectTrigger>
            <SelectContent>
              {instruments.map((i) => (
                <SelectItem key={i.symbol} value={i.symbol}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-tf`} className="type-label text-muted-foreground">
            Timeframe
          </label>
          <div className="flex flex-wrap items-center gap-1">
            <div role="group" aria-label="Common timeframes" className="flex flex-wrap gap-1">
              {BOOKMARK_TIMEFRAMES.map((tf) => (
                <button key={tf} type="button" aria-pressed={f.timeframe.trim().toUpperCase() === tf} className={toggle(f.timeframe.trim().toUpperCase() === tf)} onClick={() => set("timeframe", f.timeframe.trim().toUpperCase() === tf ? "" : tf)}>
                  {tf}
                </button>
              ))}
            </div>
            <Input
              id={`${id}-tf`}
              data-field="timeframe"
              aria-label="Timeframe, or type your own"
              placeholder="Other"
              maxLength={BOOKMARK_LIMITS.timeframe + 4}
              value={inList ? "" : f.timeframe}
              onChange={(e) => set("timeframe", e.target.value)}
              aria-invalid={shown("timeframe") ? true : undefined}
              aria-describedby={described("timeframe")}
              className="h-10 w-20 md:h-8"
            />
          </div>
        </div>
      </div>
      {problem("at")}
      {problem("zone")}
      {problem("symbol")}
      {problem("timeframe")}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-url`} className="type-label text-muted-foreground">
          Chart link (optional)
        </label>
        <Input id={`${id}-url`} data-field="chartUrl" inputMode="url" placeholder="https://" value={f.chartUrl} onChange={(e) => set("chartUrl", e.target.value)} aria-invalid={shown("chartUrl") ? true : undefined} aria-describedby={described("chartUrl")} className="h-9 w-full max-w-xl" />
        {problem("chartUrl")}
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-next`} className="type-label text-muted-foreground">
          Next focus (optional)
        </label>
        <Input id={`${id}-next`} data-field="next" placeholder="What to look for when you resume" value={f.next} onChange={(e) => set("next", e.target.value)} aria-invalid={shown("next") || shown("size") ? true : undefined} aria-describedby={described("next", "size")} className="h-9 w-full max-w-xl" />
        {problem("next")}
        {problem("size")}
      </div>

      <fieldset className="flex flex-col gap-2" data-field="skipped" tabIndex={-1}>
        <legend className="type-label mb-1 text-muted-foreground">Skipped setups (notes only; never counted as trades)</legend>
        {f.skipped.map((s, n) => (
          <div key={n} className="flex flex-wrap items-center gap-2" data-skipped={n}>
            <Input aria-label={`Skipped setup ${n + 1}, time`} data-skipped-field={`${n}-time`} inputMode="numeric" placeholder="HH:MM" value={s.time} onChange={(e) => setSkipped(n, "time", e.target.value)} aria-invalid={shown("skippedAt") ? true : undefined} aria-describedby={described("skippedAt")} className="h-9 w-24 tabular-nums" />
            <Input aria-label={`Skipped setup ${n + 1}, note`} data-skipped-field={`${n}-note`} placeholder="Why you passed on it" value={s.note} onChange={(e) => setSkipped(n, "note", e.target.value)} aria-invalid={shown("skippedNote") ? true : undefined} aria-describedby={described("skippedNote")} className="h-9 min-w-0 flex-1 basis-56" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove skipped setup ${n + 1}`}
              onClick={() => {
                set("skipped", f.skipped.filter((_, i) => i !== n));
                focusNext.current = n > 0 ? `[data-skipped-field="${n - 1}-note"]` : "[data-add-skipped]";
              }}
            >
              <X aria-hidden strokeWidth={1.5} className="size-4" />
            </Button>
          </div>
        ))}
        {problem("skippedCount")}
        {problem("skippedAt")}
        {problem("skippedNote")}
        {f.skipped.length < BOOKMARK_LIMITS.skipped ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-add-skipped
            className="self-start"
            onClick={() => {
              set("skipped", [...f.skipped, { time: "", note: "" }]);
              focusNext.current = `[data-skipped-field="${f.skipped.length}-time"]`;
            }}
          >
            <Plus aria-hidden strokeWidth={1.5} className="size-4" />
            Skipped setup
          </Button>
        ) : null}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label className="type-label flex items-center gap-2 text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 accent-foreground"
            checked={f.openTrade !== null}
            onChange={(e) => {
              set("openTrade", e.target.checked ? { direction: "long", entry: "", plan: "" } : null);
              if (e.target.checked) focusNext.current = '[data-field="openEntry"]';
            }}
          />
          A trade was open on the chart
        </label>
        {f.openTrade ? (
          <div className="flex flex-wrap items-start gap-3 pl-6">
            <div role="radiogroup" aria-label="Open trade side" className="flex gap-1 self-end">
              {(["long", "short"] as const).map((dir) => (
                <button key={dir} type="button" role="radio" aria-checked={f.openTrade?.direction === dir} className={toggle(f.openTrade?.direction === dir)} onClick={() => f.openTrade && set("openTrade", { ...f.openTrade, direction: dir })}>
                  {dir === "long" ? "Long" : "Short"}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-oe`} className="type-label text-muted-foreground">
                Entry
              </label>
              <Input id={`${id}-oe`} data-field="openEntry" inputMode="decimal" value={f.openTrade.entry} onChange={(e) => f.openTrade && set("openTrade", { ...f.openTrade, entry: e.target.value })} aria-invalid={shown("openEntry") ? true : undefined} aria-describedby={described("openEntry")} className="h-9 w-28 font-mono" />
            </div>
            <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
              <label htmlFor={`${id}-op`} className="type-label text-muted-foreground">
                Plan
              </label>
              <Input id={`${id}-op`} data-field="openPlan" placeholder="e.g. exit at 1.0740 or 15:00" value={f.openTrade.plan} onChange={(e) => f.openTrade && set("openTrade", { ...f.openTrade, plan: e.target.value })} aria-invalid={shown("openPlan") ? true : undefined} aria-describedby={described("openPlan")} className="h-9 w-full" />
            </div>
          </div>
        ) : null}
        <div className="pl-6">
          {problem("openEntry")}
          {problem("openPlan")}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="outline" size="sm" disabled={busy}>
          Save bookmark
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <p role="status" className="type-label text-muted-foreground">
          {failed ? <span className="text-warn">{failed}</span> : tried && Object.keys(problems).length ? `${Object.keys(problems).length === 1 ? "One field needs" : `${Object.keys(problems).length} fields need`} a fix before saving.` : null}
        </p>
      </div>
    </form>
  );
}
