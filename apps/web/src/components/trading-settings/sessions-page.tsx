"use client";

import { hasJanuarySummerTime, type ExecutionWindowSetting, type SessionSetting, type TradingSettings } from "@chartemis/core";
import { LayoutTemplate, Plus, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { focusSoon, selectSoon } from "@/components/editing/editing";
import { uid } from "@/components/models-next/store";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { Pick } from "@/components/settings/form-parts";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { clockText, Issues, NameInput, SaveBar, TimeInput } from "./parts";
import { PremiumSessions } from "./sessions-premium";
import { issueFor, useIssues, useSettings } from "./store";

const DAY = 24 * 60;

function zones(): string[] {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
}

/** Minute ranges of a block on the 24-hour clock, split at midnight. */
const ranges = (start: number, end: number): [number, number][] => (end > start ? [[start, end]] : [[start, DAY], [0, end]]);

/** The day at a glance: sessions on a 24-hour bar of your clock, windows on a lane beneath, overlaps in ochre. */
function Timeline({ sessions, windows, flagged, quiet = false }: { sessions: readonly SessionSetting[]; windows: readonly ExecutionWindowSetting[]; flagged: ReadonlySet<string>; /** The times are in the cards below, so the caption is for screen readers only. */ quiet?: boolean }) {
  return (
    <figure className="flex flex-col gap-1.5" aria-label="Your sessions on a 24-hour clock">
      <div className="relative h-8 overflow-hidden rounded-md bg-raised" aria-hidden>
        {sessions.flatMap((s) =>
          ranges(s.start, s.end).map(([from, to], i) => (
            <div
              key={`${s.id}-${i}`}
              className={cn(
                "absolute inset-y-1 flex items-center overflow-hidden rounded-sm border px-1.5 type-micro",
                s.entriesAllowed ? "border-moonlight bg-moonlight/20 text-foreground" : "border-dashed border-muted-foreground bg-surface text-muted-foreground",
                flagged.has(s.id) && "border-2 border-ochre",
              )}
              style={{ left: `${(from / DAY) * 100}%`, width: `${((to - from) / DAY) * 100}%` }}
            >
              {(to - from) / DAY >= 0.09 ? <span className={cn("truncate", (to - from) / DAY < 0.2 && "max-sm:hidden")}>{s.label}</span> : null}
            </div>
          )),
        )}
      </div>
      <div className="relative h-2" aria-hidden>
        {windows.flatMap((w) =>
          ranges(w.start, w.end).map(([from, to], i) => (
            <div
              key={`${w.id}-${i}`}
              className={cn("absolute inset-y-0 rounded-sm bg-moonlight/70", flagged.has(w.id) && "bg-ochre")}
              style={{ left: `calc(${(from / DAY) * 100}% + 1px)`, width: `calc(${((to - from) / DAY) * 100}% - 2px)` }}
            />
          )),
        )}
      </div>
      <div className="flex justify-between type-micro text-muted-foreground tabular-nums" aria-hidden>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h}>{String(h % 24).padStart(2, "0")}:00</span>
        ))}
      </div>
      <figcaption className={quiet ? "sr-only" : "flex flex-wrap gap-x-4 gap-y-1 type-label text-muted-foreground"}>
        {sessions.map((s) => (
          <span key={s.id} className={cn("tabular-nums", flagged.has(s.id) && "text-warn")}>
            <span className="text-foreground">{s.label}</span> {clockText(s.start)}–{clockText(s.end)}
            {s.entriesAllowed ? "" : " · no entries"}
          </span>
        ))}
        <span>Bars under the day: execution windows.</span>
      </figcaption>
    </figure>
  );
}

/** The first gap (an hour at most) inside a session that no window covers, or null when it is full. */
function freeSlot(session: SessionSetting, windows: readonly ExecutionWindowSetting[]): { start: number; end: number } | null {
  const length = (session.end - session.start + DAY) % DAY || DAY;
  const taken = windows
    .map((w) => ({ from: (w.start - session.start + DAY) % DAY, to: (w.end - session.start + DAY) % DAY || length }))
    .sort((a, b) => a.from - b.from);
  let at = 0;
  for (const t of taken) {
    if (t.from > at) break;
    at = Math.max(at, t.to);
  }
  if (at >= length) return null;
  const next = taken.find((t) => t.from >= at)?.from ?? length;
  const end = Math.min(at + 60, next);
  return { start: (session.start + at) % DAY, end: (session.start + end) % DAY };
}

/** Sessions & windows (3R-ii-a): your time zone, your sessions and the execution windows inside them. */
export function SessionsSettingsPage() {
  const settings = useSettings((s) => s.settings);
  const template = useSettings((s) => s.template);
  const change = useSettings((s) => s.change);
  // S8: the signed-in design (readiness plan 5.3); the lab shows it with `?design=premium`.
  const premium = usePremiumDashboard();
  const applyTemplate = useSettings((s) => s.applyTemplate);
  const issues = useIssues().settings;
  const allZones = useMemo(() => zones().map((z) => ({ value: z, label: z.replaceAll("_", " ") })), []);
  // Q114: only zones whose normal season is January can be followed; a stored one stays visible.
  const anchorable = useMemo(() => allZones.filter((z) => !hasJanuarySummerTime(z.value) || z.value === settings.anchorZone), [allZones, settings.anchorZone]);
  const set = (recipe: (s: TradingSettings) => TradingSettings, label: string) => change("sessions", recipe, label);
  const sessions = [...settings.sessions].sort((a, b) => a.start - b.start);
  const flagged = new Set(
    issues
      .filter((i) => / overlap\.$| must sit inside /.test(i.message))
      .map((i) => i.field.split(":")[1] ?? "")
      .filter(Boolean),
  );
  const templateAnchor = template?.settings.anchorZone ?? null;
  const fallbackAnchor =
    (templateAnchor && templateAnchor !== settings.timeZone && anchorable.some((z) => z.value === templateAnchor) ? templateAnchor : null) ??
    (settings.timeZone !== "America/New_York" && anchorable.some((z) => z.value === "America/New_York") ? "America/New_York" : null) ??
    (settings.timeZone !== "Europe/London" && anchorable.some((z) => z.value === "Europe/London") ? "Europe/London" : null) ??
    anchorable.find((z) => z.value !== settings.timeZone)?.value ??
    null;

  const updateSession = (id: string, patch: Partial<SessionSetting>, label: string) =>
    set((s) => ({ ...s, sessions: s.sessions.map((x) => (x.id === id ? { ...x, ...patch } : x)) }), label);
  const updateWindow = (id: string, patch: Partial<ExecutionWindowSetting>, label: string) =>
    set((s) => ({ ...s, executionWindows: s.executionWindows.map((w) => (w.id === id ? { ...w, ...patch } : w)) }), label);
  const freeName = (base: string, taken: readonly string[]) => {
    const t = new Set(taken.map((x) => x.toLowerCase()));
    if (!t.has(base.toLowerCase())) return base;
    for (let n = 2; ; n++) if (!t.has(`${base} ${n}`.toLowerCase())) return `${base} ${n}`;
  };
  const addSession = () => {
    const last = sessions.at(-1);
    const start = last ? last.end % DAY : 9 * 60;
    const label = freeName(
      "New session",
      settings.sessions.map((x) => x.label),
    );
    const id = uid();
    set((s) => ({ ...s, sessions: [...s.sessions, { id, label, start, end: (start + 60) % DAY, entriesAllowed: true }] }), `${label} added.`);
    selectSoon(`session-name-${id}`);
  };
  const removeSession = (x: SessionSetting) => {
    const i = sessions.findIndex((y) => y.id === x.id);
    const next = sessions[i + 1] ?? sessions[i - 1];
    set((s) => ({ ...s, sessions: s.sessions.filter((y) => y.id !== x.id), executionWindows: s.executionWindows.filter((w) => w.sessionId !== x.id) }), `${x.label} removed.`);
    // Its Remove, not its name: Ctrl+Z in a field undoes typing, not the removal.
    focusSoon(next ? `session-remove-${next.id}` : "add-session");
  };
  const addWindow = (x: SessionSetting, slot: { start: number; end: number }) => {
    const label = freeName(
      `${x.label} window`,
      settings.executionWindows.map((w) => w.label),
    );
    const id = uid();
    set((s) => ({ ...s, executionWindows: [...s.executionWindows, { id, label, sessionId: x.id, ...slot }] }), `${label} added.`);
    selectSoon(`window-name-${id}`);
  };
  const removeWindow = (w: ExecutionWindowSetting, after: string) => {
    set((s) => ({ ...s, executionWindows: s.executionWindows.filter((y) => y.id !== w.id) }), `${w.label} removed.`);
    focusSoon(after);
  };

  if (premium) {
    return (
      <PremiumSessions
        settings={settings}
        sessions={sessions}
        issues={issues}
        timeline={<Timeline sessions={sessions} windows={settings.executionWindows} flagged={flagged} quiet />}
        zones={allZones}
        anchorable={anchorable}
        fallbackAnchor={fallbackAnchor}
        template={template ? { label: template.label, start: () => applyTemplate("sessions") } : null}
        slotOf={freeSlot}
        set={set}
        updateSession={updateSession}
        updateWindow={updateWindow}
        addSession={addSession}
        removeSession={removeSession}
        addWindow={addWindow}
        removeWindow={removeWindow}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SaveBar scope="sessions" templateNote="Replaces your time zone, sessions and windows with the template's. You can undo it." />

      <section aria-labelledby="clock" className="card-surface flex flex-col gap-4 p-5">
        <h2 id="clock" className="type-card-title">
          Your clock
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="time-zone" className="type-label text-muted-foreground">
              Time zone
            </label>
            <Pick
              id="time-zone"
              label="Time zone"
              value={settings.timeZone}
              options={allZones}
              invalid={issueFor(issues, "timeZone").length > 0}
              onChange={(v) => set((s) => ({ ...s, timeZone: v }), `Time zone ${v}.`)}
            />
            <Issues id="time-zone-issues" messages={issueFor(issues, "timeZone")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="flex items-center gap-2">
              <Switch
                id="anchor"
                checked={settings.anchorZone !== null}
                disabled={settings.anchorZone === null && !fallbackAnchor}
                onCheckedChange={(on) => {
                  set((s) => ({ ...s, anchorZone: on ? fallbackAnchor : null }), on ? "Following another zone's clock." : "Plain times in your zone.");
                  if (on) focusSoon("anchor-zone");
                }}
              />
              <label htmlFor="anchor" className="type-label text-muted-foreground">
                Follow another zone&apos;s clock
              </label>
            </span>
            {settings.anchorZone !== null ? (
              <Pick
                id="anchor-zone"
                label="Zone to follow"
                value={settings.anchorZone}
                options={anchorable}
                invalid={issueFor(issues, "anchorZone").length > 0}
                onChange={(v) => set((s) => ({ ...s, anchorZone: v }), `Following ${v}.`)}
              />
            ) : null}
            <Issues id="anchor-issues" messages={issueFor(issues, "anchorZone")} />
          </div>
        </div>
        <p className="type-label max-w-[70ch] text-muted-foreground">
          {settings.anchorZone
            ? `Your session times are written in ${settings.timeZone.replaceAll("_", " ")} time but follow ${settings.anchorZone.replaceAll("_", " ")}. In the weeks when only one of the two zones has changed its clocks, they run an hour early or late on your clock.`
            : "Your session times are plain times in your zone, all year. Turn on Follow another zone's clock if your sessions follow another market's open, as London times that follow New York do."}
        </p>
      </section>

      <section aria-labelledby="sessions" className="card-surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="sessions" className="type-card-title">
            Sessions and execution windows
          </h2>
          {sessions.length ? (
            <Button id="add-session" variant="secondary" size="sm" onClick={addSession}>
              <Plus aria-hidden strokeWidth={1.5} /> Add session
            </Button>
          ) : null}
        </div>
        {sessions.length ? (
          <Timeline sessions={sessions} windows={settings.executionWindows} flagged={flagged} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="type-body text-muted-foreground">No sessions yet. Add the sessions you trade, or start from a template.</p>
            <span className="flex items-center gap-2">
              {template ? (
                <Button onClick={() => applyTemplate("sessions")}>
                  <LayoutTemplate aria-hidden strokeWidth={1.5} /> Start from {template.label}
                </Button>
              ) : null}
              <Button id="add-session" variant="secondary" onClick={addSession}>
                <Plus aria-hidden strokeWidth={1.5} /> Add session
              </Button>
            </span>
          </div>
        )}
        <Issues id="sessions-issues" messages={[...issueFor(issues, "sessions"), ...issueFor(issues, "windows")]} />
        <ul className="flex flex-col">
          {sessions.map((x) => {
            const own = issueFor(issues, `session:${x.id}`);
            const windows = settings.executionWindows.filter((w) => w.sessionId === x.id).sort((a, b) => a.start - b.start);
            const slot = freeSlot(x, windows);
            return (
              <li key={x.id} className="flex flex-col gap-2 border-b border-border py-4 first:pt-1 last:border-b-0">
                <div className="flex flex-wrap items-center gap-2">
                  <NameInput
                    id={`session-name-${x.id}`}
                    value={x.label}
                    label={`Session name: ${x.label}`}
                    invalid={own.length > 0}
                    describedBy={`session-${x.id}-issues`}
                    onCommit={(v) => updateSession(x.id, { label: v }, `Renamed to ${v}.`)}
                  />
                  <TimeInput value={x.start} label={`${x.label} starts`} invalid={own.length > 0} onCommit={(v) => updateSession(x.id, { start: v }, `${x.label} starts ${clockText(v)}.`)} />
                  <span aria-hidden className="text-muted-foreground">
                    –
                  </span>
                  <TimeInput value={x.end} label={`${x.label} ends`} invalid={own.length > 0} onCommit={(v) => updateSession(x.id, { end: v }, `${x.label} ends ${clockText(v)}.`)} />
                  <span className="ml-1 flex items-center gap-2">
                    <Switch
                      id={`entries-${x.id}`}
                      checked={x.entriesAllowed}
                      onCheckedChange={(on) => updateSession(x.id, { entriesAllowed: on }, on ? `Entries allowed in ${x.label}.` : `No entries in ${x.label}.`)}
                    />
                    <label htmlFor={`entries-${x.id}`} className="type-label text-muted-foreground">
                      Entries allowed
                    </label>
                  </span>
                  <Button variant="ghost" size="icon-sm" id={`session-remove-${x.id}`} className="ml-auto" aria-label={`Remove ${x.label}`} onClick={() => removeSession(x)}>
                    <Trash2 aria-hidden strokeWidth={1.5} />
                  </Button>
                </div>
                <Issues id={`session-${x.id}-issues`} messages={own} />
                <div className="flex flex-col gap-2 pl-4">
                  {windows.map((w, wi) => {
                    const mine = issueFor(issues, `window:${w.id}`);
                    const after = windows[wi + 1] ?? windows[wi - 1];
                    return (
                      <div key={w.id} className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="type-label w-16 text-muted-foreground">Window</span>
                          <NameInput
                            id={`window-name-${w.id}`}
                            value={w.label}
                            label={`Window name: ${w.label}`}
                            invalid={mine.length > 0}
                            describedBy={`window-${w.id}-issues`}
                            onCommit={(v) => updateWindow(w.id, { label: v }, `Renamed to ${v}.`)}
                          />
                          <TimeInput value={w.start} label={`${w.label} starts`} invalid={mine.length > 0} onCommit={(v) => updateWindow(w.id, { start: v }, `${w.label} starts ${clockText(v)}.`)} />
                          <span aria-hidden className="text-muted-foreground">
                            –
                          </span>
                          <TimeInput value={w.end} label={`${w.label} ends`} invalid={mine.length > 0} onCommit={(v) => updateWindow(w.id, { end: v }, `${w.label} ends ${clockText(v)}.`)} />
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="ml-auto"
                            id={`window-remove-${w.id}`}
                            aria-label={`Remove ${w.label}`}
                            onClick={() => removeWindow(w, after ? `window-remove-${after.id}` : `add-window-${x.id}`)}
                          >
                            <Trash2 aria-hidden strokeWidth={1.5} />
                          </Button>
                        </div>
                        <Issues id={`window-${w.id}-issues`} messages={mine} />
                      </div>
                    );
                  })}
                  <span className="flex items-center gap-2">
                    <Button id={`add-window-${x.id}`} variant="ghost" size="sm" className="text-muted-foreground" disabled={!slot} onClick={() => slot && addWindow(x, slot)}>
                      <Plus aria-hidden strokeWidth={1.5} /> Add window
                    </Button>
                    {!slot ? <span className="type-label text-muted-foreground">Windows already cover {x.label}.</span> : null}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="type-label max-w-[70ch] text-muted-foreground">
          A trade&apos;s execution window and session tags come from its entry time and these windows, so you never tag them by hand. A window&apos;s name is its tag.
        </p>
      </section>
    </div>
  );
}
