"use client";

import type { ExecutionWindowSetting, SessionSetting, SettingsIssue, TradingSettings } from "@chartemis/core";
import { LayoutTemplate, Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { focusSoon } from "@/components/editing/editing";
import { Pick } from "@/components/settings/form-parts";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { clockText, Issues, NameInput, SaveBar, TimeInput } from "./parts";
import { FIELD, FormAndRail, Panel } from "./settings-premium";
import { issueFor } from "./store";

type Option = { value: string; label: string };
type Slot = { start: number; end: number };

/**
 * S8 · Settings → Sessions & windows preview (docs/design/premium-overhaul.md §1.4 and "Settings").
 * Each session is a card with its windows inside it. The store, the autosave, the checks and every
 * edit are the current page's, passed in; only the arrangement changes. Drawn only in the lab.
 */
export function PremiumSessions({
  settings,
  sessions,
  issues,
  timeline,
  zones,
  anchorable,
  fallbackAnchor,
  template,
  slotOf,
  set,
  updateSession,
  updateWindow,
  addSession,
  removeSession,
  addWindow,
  removeWindow,
}: {
  settings: TradingSettings;
  /** By start time. */
  sessions: readonly SessionSetting[];
  issues: readonly SettingsIssue[];
  timeline: ReactNode;
  zones: readonly Option[];
  anchorable: readonly Option[];
  fallbackAnchor: string | null;
  template: { readonly label: string; readonly start: () => void } | null;
  slotOf: (session: SessionSetting, windows: readonly ExecutionWindowSetting[]) => Slot | null;
  set: (recipe: (s: TradingSettings) => TradingSettings, label: string) => void;
  updateSession: (id: string, patch: Partial<SessionSetting>, label: string) => void;
  updateWindow: (id: string, patch: Partial<ExecutionWindowSetting>, label: string) => void;
  addSession: () => void;
  removeSession: (x: SessionSetting) => void;
  addWindow: (x: SessionSetting, slot: Slot) => void;
  removeWindow: (w: ExecutionWindowSetting, after: string) => void;
}) {
  const zone = (z: string) => z.replaceAll("_", " ");
  const add = (
    <Button id="add-session" variant="secondary" size="sm" onClick={addSession}>
      <Plus aria-hidden strokeWidth={1.5} /> Add session
    </Button>
  );
  return (
    <FormAndRail
      name="sessions"
      form={
        <>
          <SaveBar scope="sessions" presentation="premium" hideTemplate={!sessions.length} templateNote="Replaces your time zone, sessions and windows with the template's. You can undo it." />
          <Panel
            id="sessions"
            title="Sessions"
            tip="A trade's session and execution window tags come from its entry time and these times, so you never tag them by hand. A window's name is its tag."
            aside={sessions.length ? add : null}
          >
            {sessions.length ? (
              timeline
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="type-body text-muted-foreground">No sessions yet.</p>
                <span className="flex flex-wrap items-center gap-2">
                  {template ? (
                    <Button onClick={template.start}>
                      <LayoutTemplate aria-hidden strokeWidth={1.5} /> Start from {template.label}
                    </Button>
                  ) : null}
                  {add}
                </span>
              </div>
            )}
            <Issues id="sessions-issues" messages={[...issueFor(issues, "sessions"), ...issueFor(issues, "windows")]} />
          </Panel>
          {sessions.length ? (
            <ul aria-label="Your sessions" className="flex flex-col gap-4">
              {sessions.map((x) => {
                const own = issueFor(issues, `session:${x.id}`);
                const windows = settings.executionWindows.filter((w) => w.sessionId === x.id).sort((a, b) => a.start - b.start);
                const slot = slotOf(x, windows);
                return (
                  <li key={x.id} data-session-card className="card-surface flex min-w-0 flex-col gap-3 p-4">
                    <TimeRow
                      name={
                        <NameInput
                          id={`session-name-${x.id}`}
                          value={x.label}
                          label={`Session name: ${x.label}`}
                          invalid={own.length > 0}
                          describedBy={`session-${x.id}-issues`}
                          onCommit={(v) => updateSession(x.id, { label: v }, `Renamed to ${v}.`)}
                          className={cn(FIELD, "w-full font-medium")}
                        />
                      }
                      label={x.label}
                      start={x.start}
                      end={x.end}
                      invalid={own.length > 0}
                      describedBy={`session-${x.id}-issues`}
                      onStart={(v) => updateSession(x.id, { start: v }, `${x.label} starts ${clockText(v)}.`)}
                      onEnd={(v) => updateSession(x.id, { end: v }, `${x.label} ends ${clockText(v)}.`)}
                      removeId={`session-remove-${x.id}`}
                      onRemove={() => removeSession(x)}
                    >
                      <span className="flex min-h-11 items-center gap-2">
                        <Switch
                          id={`entries-${x.id}`}
                          aria-labelledby={`entries-${x.id}-label`}
                          checked={x.entriesAllowed}
                          onCheckedChange={(on) => updateSession(x.id, { entriesAllowed: on }, on ? `Entries allowed in ${x.label}.` : `No entries in ${x.label}.`)}
                        />
                        <label id={`entries-${x.id}-label`} htmlFor={`entries-${x.id}`} className="type-label text-muted-foreground">
                          Entries allowed
                        </label>
                      </span>
                    </TimeRow>
                    <Issues id={`session-${x.id}-issues`} messages={own} />
                    <div className={windows.length ? "card-well flex flex-col gap-2 p-3" : "flex flex-wrap items-center justify-between gap-x-3 border-t border-hairline pt-2"}>
                      <h3 className="type-label text-muted-foreground">
                        {windows.length ? "Execution windows" : x.entriesAllowed ? "No execution windows" : "No entries in this session"}
                      </h3>
                      {windows.length ? (
                        <ul aria-label={`${x.label} windows`} className="flex flex-col gap-2 max-sm:gap-4">
                          {windows.map((w, i) => {
                            const mine = issueFor(issues, `window:${w.id}`);
                            const after = windows[i + 1] ?? windows[i - 1];
                            return (
                              <li key={w.id} className="flex flex-col gap-1">
                                <TimeRow
                                  name={
                                    <NameInput
                                      id={`window-name-${w.id}`}
                                      value={w.label}
                                      label={`Window name: ${w.label}`}
                                      invalid={mine.length > 0}
                                      describedBy={`window-${w.id}-issues`}
                                      onCommit={(v) => updateWindow(w.id, { label: v }, `Renamed to ${v}.`)}
                                      className={cn(FIELD, "w-full")}
                                    />
                                  }
                                  label={w.label}
                                  start={w.start}
                                  end={w.end}
                                  invalid={mine.length > 0}
                                  describedBy={`window-${w.id}-issues`}
                                  onStart={(v) => updateWindow(w.id, { start: v }, `${w.label} starts ${clockText(v)}.`)}
                                  onEnd={(v) => updateWindow(w.id, { end: v }, `${w.label} ends ${clockText(v)}.`)}
                                  removeId={`window-remove-${w.id}`}
                                  onRemove={() => removeWindow(w, after ? `window-remove-${after.id}` : `add-window-${x.id}`)}
                                />
                                <Issues id={`window-${w.id}-issues`} messages={mine} />
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                      <span className="flex flex-wrap items-center gap-2">
                        <Button id={`add-window-${x.id}`} variant="ghost" size="sm" className="text-muted-foreground" aria-label={`Add window to ${x.label}`} disabled={!slot} onClick={() => slot && addWindow(x, slot)}>
                          <Plus aria-hidden strokeWidth={1.5} /> Add window
                        </Button>
                        {!slot ? <span className="type-label text-muted-foreground">Windows already cover {x.label}.</span> : null}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      }
      rail={
        <Panel
          id="clock"
          title="Your clock"
          tip={
            settings.anchorZone
              ? `Your session times are written in ${zone(settings.timeZone)} time but follow ${zone(settings.anchorZone)}. In the weeks when only one of the two zones has changed its clocks, they run an hour early or late on your clock.`
              : "Your session times are plain times in your zone, all year. Follow another zone's clock if your sessions follow another market's open, as London times that follow New York do."
          }
        >
          <div className="flex flex-col gap-1.5">
            <label htmlFor="time-zone" className="type-label text-muted-foreground">
              Time zone
            </label>
            <Pick id="time-zone" label="Time zone" value={settings.timeZone} options={zones} invalid={issueFor(issues, "timeZone").length > 0} onChange={(v) => set((s) => ({ ...s, timeZone: v }), `Time zone ${v}.`)} />
            <Issues id="time-zone-issues" messages={issueFor(issues, "timeZone")} />
          </div>
          <div className="flex flex-col gap-1.5 border-t border-hairline pt-2">
            <span className="flex min-h-11 items-center justify-between gap-3">
              <label id="anchor-label" htmlFor="anchor" className="type-body">
                Follow another zone&apos;s clock
              </label>
              <Switch
                id="anchor"
                aria-labelledby="anchor-label"
                checked={settings.anchorZone !== null}
                disabled={settings.anchorZone === null && !fallbackAnchor}
                onCheckedChange={(on) => {
                  set((s) => ({ ...s, anchorZone: on ? fallbackAnchor : null }), on ? "Following another zone's clock." : "Plain times in your zone.");
                  if (on) focusSoon("anchor-zone");
                }}
              />
            </span>
            {settings.anchorZone !== null ? (
              <Pick id="anchor-zone" label="Zone to follow" value={settings.anchorZone} options={anchorable} invalid={issueFor(issues, "anchorZone").length > 0} onChange={(v) => set((s) => ({ ...s, anchorZone: v }), `Following ${v}.`)} />
            ) : null}
            <Issues id="anchor-issues" messages={issueFor(issues, "anchorZone")} />
          </div>
        </Panel>
      }
    />
  );
}

/** A name with its start and end, and Remove at the end. Under 560px of form the times drop below the name. */
function TimeRow({
  name,
  label,
  start,
  end,
  invalid,
  describedBy,
  onStart,
  onEnd,
  removeId,
  onRemove,
  children,
}: {
  name: ReactNode;
  label: string;
  start: number;
  end: number;
  invalid: boolean;
  describedBy: string;
  onStart: (v: number) => void;
  onEnd: (v: number) => void;
  removeId: string;
  onRemove: () => void;
  /** The session's own switch, between the times and Remove. */
  children?: ReactNode;
}) {
  const time = cn(FIELD, "w-20");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 [grid-template-areas:'name_remove'_'times_times'_'extra_extra'] @min-[600px]/form:grid-cols-[minmax(0,1fr)_auto_9rem_auto] @min-[600px]/form:[grid-template-areas:'name_times_extra_remove']">
      <div className="min-w-0 [grid-area:name]">{name}</div>
      <div className="flex items-center gap-2 [grid-area:times]">
        <TimeInput value={start} label={`${label} starts`} invalid={invalid} describedBy={describedBy} onCommit={onStart} className={time} />
        <span aria-hidden className="text-muted-foreground">–</span>
        <TimeInput value={end} label={`${label} ends`} invalid={invalid} describedBy={describedBy} onCommit={onEnd} className={time} />
      </div>
      <div className={cn("[grid-area:extra]", !children && "@max-[599px]/form:hidden")}>{children}</div>
      <Button variant="ghost" size="icon-sm" className="[grid-area:remove] max-sm:size-11 pointer-coarse:size-11" id={removeId} aria-label={`Remove ${label}`} onClick={onRemove}>
        <Trash2 aria-hidden strokeWidth={1.5} />
      </Button>
    </div>
  );
}
