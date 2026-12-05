"use client";

import { Ban, Check, Clock, History, Info } from "lucide-react";
import { useRef, useState } from "react";
import { RichTextToolbar } from "@/components/rich-text-toolbar";
import { UploadZone } from "@/components/trade/other-tabs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { LAST_TRADING_DAY, NOTE_TEMPLATES, RITUAL_STAGES, WEEK_EVENTS, type CalendarEvent, type NoteTemplate } from "@/lab/start-my-day-data";
import { LAB_SETTINGS } from "@/lab/trading-settings";

/** Template text with its [placeholders] muted, so what is still to fill stands out. */
export function TemplateText({ body, className }: { body: string; className?: string }) {
  return (
    <div className={cn("text-sm leading-relaxed whitespace-pre-wrap", className)}>
      {body.split(/(\[[^\]]*\])/g).map((part, i) =>
        part.startsWith("[") ? (
          <span key={i} className="text-muted-foreground">
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </div>
  );
}

/** The template picker (not captured in TradeZella; fallback §2.6: a list with a preview). */
export function TemplatePicker({
  open,
  onOpenChange,
  folder = "day",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Which folder's default is marked and selected first. */
  folder?: NoteTemplate["folder"];
}) {
  const isDefault = (t: NoteTemplate) => t.folder === folder && t.isDefault;
  const [selected, setSelected] = useState<NoteTemplate>(NOTE_TEMPLATES.find(isDefault)!);
  // Focus starts on the preview, so the gold focus ring is not mistaken for the selection.
  const preview = useRef<HTMLElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent initialFocus={preview} className="flex max-h-[85dvh] flex-col gap-4 sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Choose template</DialogTitle>
          <DialogDescription>{folder === "day" ? "The default fills every new plan note." : "The default fills every new trade note."}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 min-h-0 flex-1 gap-4 sm:grid-cols-[220px_minmax(0,1fr)]">
          <ul className="flex flex-col gap-1" aria-label="Templates">
            {NOTE_TEMPLATES.filter((t) => t.folder === folder).map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  aria-pressed={t.id === selected.id}
                  onClick={() => setSelected(t)}
                  className={cn(
                    "flex w-full flex-col items-start gap-0.5 rounded-md px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    t.id === selected.id ? "segment-active" : "hover:bg-raised",
                  )}
                >
                  <span className="text-sm font-medium">{t.name}</span>
                  <span className="type-label text-muted-foreground">
                    {t.source}
                    {isDefault(t) ? " · Default" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <section
            ref={preview}
            aria-label={`Preview: ${selected.name}`}
            tabIndex={0}
            className="min-h-0 overflow-y-auto rounded-md bg-raised p-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <TemplateText body={selected.body} />
          </section>
        </div>
        <DialogFooter>
          <Button variant="secondary" disabled={isDefault(selected)}>
            {isDefault(selected) ? (
              <>
                <Check aria-hidden strokeWidth={1.5} /> Default
              </>
            ) : (
              "Set as default"
            )}
          </Button>
          <Button onClick={() => onOpenChange(false)}>Use template</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const OCHRE_CHIP =
  "type-label inline-flex items-center gap-1.5 rounded-sm bg-[color-mix(in_srgb,var(--color-ochre)_var(--tint-strength),transparent)] px-2 py-1 text-ochre tabular-nums";
const sessionLabel = (id: string | null) => LAB_SETTINGS.sessions.find((x) => x.id === id)?.label ?? "blocked";

/** What the news rules say about one release (risk_management §4). */
function Restriction({ event }: { event: CalendarEvent }) {
  const r = event.restriction;
  if (r.kind === "session-blocked" && r.session === null) {
    // Before London opens the rules name no session (handoff Q37): information, not a ban.
    return (
      <span className="flex flex-col items-start gap-1">
        <span className="type-label inline-flex items-center gap-1.5 text-moonlight">
          <Info aria-hidden strokeWidth={2} className="size-3.5" /> {r.matched} before London opens: not covered by the news rules. Ask before trading.
        </span>
        {r.cancelPendingAt ? <span className="type-label text-muted-foreground tabular-nums">Cancel pending limits at {r.cancelPendingAt}</span> : null}
        <span className="type-label text-muted-foreground">Open positions: close before high impact</span>
      </span>
    );
  }
  if (r.kind === "session-blocked") {
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={OCHRE_CHIP}>
          <Ban aria-hidden strokeWidth={2} className="size-3.5" />
          No trading the {sessionLabel(r.session)} session ({r.matched})
        </span>
        {r.cancelPendingAt ? <span className="type-label text-muted-foreground tabular-nums">Cancel pending limits at {r.cancelPendingAt}</span> : null}
        <span className="type-label text-muted-foreground">Open positions: close before high impact</span>
      </span>
    );
  }
  if (r.kind === "no-entries") {
    return (
      <span className="flex flex-col items-start gap-1">
        <span className={OCHRE_CHIP}>
          <Clock aria-hidden strokeWidth={2} className="size-3.5" /> No new entries {r.from}–{r.to}
        </span>
        {r.cancelPendingAt ? <span className="type-label text-muted-foreground tabular-nums">Cancel pending limits at {r.cancelPendingAt}</span> : null}
      </span>
    );
  }
  if (r.kind === "warning") {
    return (
      <span className="type-label inline-flex items-center gap-1.5 text-moonlight">
        <Info aria-hidden strokeWidth={2} className="size-3.5" /> Not a rule: {r.reason}
      </span>
    );
  }
  return <span className="type-label text-muted-foreground">No restriction</span>;
}

/**
 * The week's economic calendar with Ikram's news rules applied (risk_management §4). The
 * calendar's own impact label is not shown: only the rules decide (design-direction §2.6).
 */
function EventCalendar({ events }: { events: readonly CalendarEvent[] }) {
  return (
    <section aria-labelledby="event-calendar" className="flex flex-col gap-4 rounded-xl bg-raised/60 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="event-calendar" className="type-card-title">
          Event calendar
        </h2>
        <span className="type-micro rounded-sm bg-raised px-2 py-0.5 text-muted-foreground">Sample events</span>
      </div>
      <p className="type-micro text-muted-foreground">This week · UK times · rules apply to US releases</p>
      {events.length ? (
        <ul className="flex flex-col divide-y divide-border">
          {events.map((e) => (
            <li key={`${e.day}-${e.time}-${e.currency}`} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-baseline justify-between gap-3">
                <p className="min-w-0 text-sm font-medium">
                  {e.names.join(" · ")}
                  {e.currency !== "USD" ? <span className="type-label ml-1.5 text-muted-foreground">{e.currency}</span> : null}
                </p>
                <p className="type-label shrink-0 text-muted-foreground tabular-nums">
                  {e.day} · {e.time}
                </p>
              </div>
              <Restriction event={e} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="type-label text-muted-foreground">No events this week.</p>
      )}
    </section>
  );
}

/** Plan & Trade (design-direction §2.6, `9ef29892`): the plan note, screenshots and the week's events. */
/** TradeZella's Import banner for the last trading day (§2.6). Shown only while that day is not imported. */
function ImportBanner({ day }: { day: string }) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-xl bg-[color-mix(in_srgb,var(--color-moonlight)_var(--tint-strength),transparent)] px-5 py-3"
    >
      <History aria-hidden strokeWidth={1.5} className="size-5 text-moonlight" />
      <p className="type-body">Trades from {day} are not imported yet.</p>
      <Button variant="secondary" size="sm" className="bg-surface">
        Import
      </Button>
    </div>
  );
}

export function PlanTab({
  templatesOpen = false,
  importPending = false,
  events = WEEK_EVENTS,
}: {
  templatesOpen?: boolean;
  importPending?: boolean;
  /** The week's events; the lab's news-rules screen passes a sample of every rule state. */
  events?: readonly CalendarEvent[];
}) {
  const [picker, setPicker] = useState(templatesOpen);
  const planned = RITUAL_STAGES.find((s) => s.id === "planning");
  const memo = NOTE_TEMPLATES.find((t) => t.folder === "day" && t.isDefault)!;
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      {importPending || !LAST_TRADING_DAY.imported ? (
        <div className="xl:col-span-2">
          <ImportBanner day={LAST_TRADING_DAY.label} />
        </div>
      ) : null}
      <div className="flex flex-col gap-6">
        <section aria-labelledby="plan-notes" className="card-surface flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="plan-notes" className="type-card-title">
              Notes
            </h2>
            <p className="type-label text-muted-foreground">
              {memo.name} (default){planned?.at ? ` · Plan done ${planned.at}` : ""}
            </p>
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setPicker(true)}>
              Choose template
            </Button>
          </div>
          <RichTextToolbar />
          <div className="min-h-[360px] rounded-md border border-input bg-surface p-4" aria-label="Plan note" role="textbox" aria-multiline="true" aria-readonly="true">
            <TemplateText body={memo.body} />
          </div>
        </section>
        <section aria-labelledby="plan-screenshots" className="card-surface flex flex-col gap-3 p-5">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h2 id="plan-screenshots" className="type-card-title">
              Screenshots
            </h2>
            <p className="type-label text-muted-foreground">Chart snapshots as the session unfolds</p>
          </div>
          <UploadZone />
        </section>
      </div>
      <EventCalendar events={events} />
      <TemplatePicker open={picker} onOpenChange={setPicker} />
    </div>
  );
}
