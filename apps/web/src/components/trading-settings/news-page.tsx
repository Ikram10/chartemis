"use client";

import { groupReleases, NEWS_CATALOGUE, newsRestriction, wallTime, zonedWallTimeToUtc, type NewsMode, type NewsReleaseSetting, type TradingSettings } from "@chartemis/core";
import { Pick } from "@/components/settings/form-parts";
import { Switch } from "@/components/ui/switch";
import { focusSoon } from "@/components/editing/editing";
import { usePremiumDashboard } from "@/components/shell/use-premium-design";
import { Issues, NumberInput, SaveBar } from "./parts";
import { FIELD, FormAndRail, Panel, SettingRow } from "./settings-premium";
import { issueFor, useIssues, useSettings } from "./store";

const MODES: readonly { value: NewsMode; label: string }[] = [
  { value: "session", label: "No trading the session" },
  { value: "window", label: "No entries near the release" },
  { value: "warn", label: "Warn only" },
];

/**
 * Sample releases the page explains your rules with, each at its usual time on its own day in
 * November 2026 (US and Canadian data at 08:30 New York, the Fed decision at 14:00 New York), shown
 * in your zone. Labelled as samples; they are not a calendar.
 */
const SAMPLES = [
  { key: "us-cpi", name: "CPI m/m", currency: "USD", day: 12, zone: "America/New_York", at: [8, 30] },
  { key: "us-retail-sales", name: "Retail Sales m/m", currency: "USD", day: 16, zone: "America/New_York", at: [8, 30] },
  { key: "us-fomc", name: "Federal Funds Rate", currency: "USD", day: 18, zone: "America/New_York", at: [14, 0] },
  { key: "eu-ca-cpi", name: "CPI y/y", currency: "CAD", day: 17, zone: "America/Toronto", at: [8, 30] },
] as const;
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const two = (n: number) => String(n).padStart(2, "0");

function sampleIn(settings: TradingSettings, sample: (typeof SAMPLES)[number]) {
  const at = zonedWallTimeToUtc(2026, 11, sample.day, sample.at[0], sample.at[1], sample.zone);
  const w = wallTime(at, settings.timeZone);
  return { date: `${w.year}-${two(w.month)}-${two(w.day)}`, time: `${two(w.hour)}:${two(w.minute)}`, day: `${WEEKDAY[w.weekday]} ${w.day} Nov` };
}

function describe(settings: TradingSettings, sample: (typeof SAMPLES)[number], when: { date: string; time: string }): string {
  const release = groupReleases([{ currency: sample.currency, date: when.date, time: when.time, name: sample.name }], settings)[0]!;
  const r = newsRestriction(release, settings);
  const session = (id: string | null) => settings.sessions.find((s) => s.id === id)?.label;
  const cancel = r.kind !== "warning" && r.kind !== "none" && r.cancelPendingAt ? `; cancel pending limits at ${r.cancelPendingAt}` : "";
  if (r.kind === "session-blocked") return r.session ? `No trading the ${session(r.session)} session${cancel}.` : "Falls outside your sessions: it blocks nothing.";
  if (r.kind === "no-entries") return `No new entries ${r.from}–${r.to}${cancel}.`;
  if (r.kind === "warning") return "Shown as a warning; blocks nothing.";
  return "Nothing: you have no rule for it.";
}

/** News (3R-ii-a; Ikram, 26 Nov): pick releases from Chartemis's list and say what each does. No pattern editing. */
export function NewsSettingsPage() {
  const settings = useSettings((s) => s.settings);
  const template = useSettings((s) => s.template?.settings.news ?? null);
  const change = useSettings((s) => s.change);
  // S8: the signed-in design (readiness plan 5.3); the lab shows it with `?design=premium`.
  const premium = usePremiumDashboard();
  const issues = useIssues().settings;
  const news = settings.news;
  const set = (recipe: (n: TradingSettings["news"]) => TradingSettings["news"], label: string) => change("news", (s) => ({ ...s, news: recipe(s.news) }), label);
  const setRelease = (key: string, patch: Partial<NewsReleaseSetting> | null, label: string) =>
    set((n) => {
      if (patch === null) return { ...n, releases: n.releases.filter((r) => r.key !== key) };
      if (n.releases.some((r) => r.key === key)) return { ...n, releases: n.releases.map((r) => (r.key === key ? { ...r, ...patch } : r)) };
      // In the catalogue's order, so the strongest-first rule is predictable.
      const order = NEWS_CATALOGUE.map((e) => e.key);
      const next = [...n.releases, { key, mode: "warn" as NewsMode, minutes: null, ...patch }];
      return { ...n, releases: next.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key)) };
    }, label);
  /** Turning a release on starts from the template's rule for it, else as a warning. */
  const startRule = (key: string): Partial<NewsReleaseSetting> => {
    const t = template?.releases.find((r) => r.key === key);
    return t ? { mode: t.mode, minutes: t.minutes } : { mode: "warn", minutes: null };
  };
  const byStart = [...settings.sessions].sort((a, b) => a.start - b.start);
  const sessionOptions = byStart.map((s) => ({ value: s.id, label: s.label }));
  const entrySessions = byStart.filter((s) => s.entriesAllowed).map((s) => ({ value: s.id, label: s.label }));
  const late = news.lateRelease;
  const templateLead = template?.cancelPendingMinutesBefore ?? null;
  const templateLate = template?.lateRelease;
  /** The late rule's first setting: the template's when its sessions exist, else the last session that allows entries and the one before it. */
  const firstLate = () => {
    if (templateLate && settings.sessions.some((s) => s.id === templateLate.fromSessionId) && settings.sessions.some((s) => s.id === templateLate.blocksSessionId)) return templateLate;
    const blocks = entrySessions.at(-1)?.value;
    const at = byStart.findIndex((s) => s.id === blocks);
    const from = byStart[Math.max(0, at - 1)]?.id;
    return blocks && from ? { fromSessionId: from, blocksSessionId: blocks } : null;
  };

  if (premium) {
    const lead = issueFor(issues, "news.cancel");
    return (
      <FormAndRail
        name="news"
        form={
          <>
            <SaveBar scope="news" presentation="premium" templateNote="Replaces your news rules with the template's. You can undo it." />
            <Panel
              id="releases"
              title="Releases"
              tip="Releases are known by their names, never by a calendar's impact label. When two apply at once, a session block wins over a window, and a window over a warning."
            >
              <ul>
                {NEWS_CATALOGUE.map((entry) => {
                  const rule = news.releases.find((r) => r.key === entry.key);
                  const own = issueFor(issues, `news:${entry.key}`);
                  return (
                    <SettingRow
                      key={entry.key}
                      id={`news-${entry.key}`}
                      title={entry.label}
                      description={entry.currencies.join(", ")}
                      on={!!rule}
                      onToggle={(on) => setRelease(entry.key, on ? startRule(entry.key) : null, on ? `${entry.label} on.` : `${entry.label}: no rule.`)}
                      issues={own}
                      issuesId={`news-${entry.key}-issues`}
                    >
                      {rule ? (
                        <span className="flex flex-wrap items-center gap-2">
                          {rule.mode === "window" ? (
                            <span className="flex items-center gap-1">
                              <span aria-hidden className="type-body text-muted-foreground">±</span>
                              <NumberInput
                                label={`${entry.label}: minutes either side`}
                                step={1}
                                min={1}
                                value={rule.minutes}
                                invalid={own.length > 0}
                                describedBy={`news-${entry.key}-issues`}
                                onCommit={(v) => setRelease(entry.key, { minutes: v }, `${entry.label}: ±${v} min.`)}
                                suffix="min"
                                className={FIELD}
                              />
                            </span>
                          ) : null}
                          <span className="w-56 max-w-full max-sm:w-full">
                            <Pick
                              id={`news-mode-${entry.key}`}
                              label={`${entry.label}: rule`}
                              value={rule.mode}
                              options={MODES}
                              onChange={(mode) =>
                                setRelease(
                                  entry.key,
                                  { mode, minutes: mode === "window" ? (rule.minutes ?? template?.releases.find((r) => r.mode === "window")?.minutes ?? 15) : null },
                                  `${entry.label}: ${MODES.find((m) => m.value === mode)!.label.toLowerCase()}.`,
                                )
                              }
                            />
                          </span>
                        </span>
                      ) : (
                        <span className="type-label text-muted-foreground">No rule</span>
                      )}
                    </SettingRow>
                  );
                })}
              </ul>
            </Panel>
            <Panel id="news-orders" title="Pending orders and late releases">
              <ul>
                <SettingRow
                  id="cancel-lead"
                  title="Cancel unfilled limit orders"
                  description="Before a release you block or keep entries away from, or at the blocked session's start if that is earlier. Warnings never cancel anything."
                  on={news.cancelPendingMinutesBefore !== null}
                  onToggle={(on) => {
                    set((x) => ({ ...x, cancelPendingMinutesBefore: on ? (templateLead ?? 15) : null }), on ? "Cancel limits before releases on." : "Cancel limits rule off.");
                    if (on) focusSoon("cancel-lead-input");
                  }}
                  issues={lead}
                  issuesId="cancel-issues"
                >
                  <NumberInput
                    id="cancel-lead-input"
                    label="Minutes before a release you block"
                    step={1}
                    min={0}
                    value={news.cancelPendingMinutesBefore}
                    disabled={news.cancelPendingMinutesBefore === null}
                    invalid={lead.length > 0}
                    describedBy="cancel-issues"
                    onCommit={(v) => set((x) => ({ ...x, cancelPendingMinutesBefore: v }), `Cancel limits ${v} min before.`)}
                    suffix="min before"
                    className={FIELD}
                  />
                </SettingRow>
                <SettingRow
                  id="late-release"
                  title="Late releases"
                  description={`A blocking release at or after one session's start blocks another. Otherwise it blocks the session it falls in, when that session allows entries.${sessionOptions.length ? "" : " Add your sessions first, under Sessions & windows."}`}
                  on={late !== null}
                  disabled={late === null && firstLate() === null}
                  onToggle={(on) => set((x) => ({ ...x, lateRelease: on ? firstLate() : null }), on ? "Late-release rule on." : "Late-release rule off.")}
                  issues={issueFor(issues, "news.late")}
                  issuesId="late-issues"
                />
              </ul>
              {late ? (
                <div className="grid grid-cols-1 gap-3 @min-[480px]/form:grid-cols-2">
                  <span className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="late-from" className="type-label text-muted-foreground">Released from the start of</label>
                    <Pick id="late-from" label="From the start of" value={late.fromSessionId} options={sessionOptions} onChange={(v) => set((x) => ({ ...x, lateRelease: { ...late, fromSessionId: v } }), "Late-release rule changed.")} />
                  </span>
                  <span className="flex min-w-0 flex-col gap-1.5">
                    <label htmlFor="late-blocks" className="type-label text-muted-foreground">Blocks</label>
                    <Pick id="late-blocks" label="Blocks" value={late.blocksSessionId} options={entrySessions} onChange={(v) => set((x) => ({ ...x, lateRelease: { ...late, blocksSessionId: v } }), "Late-release rule changed.")} />
                  </span>
                </div>
              ) : null}
            </Panel>
          </>
        }
        rail={
          <Panel id="news-sample" title="What your rules do" tip="Each at its usual time, shown in your time.">
            <p className="type-label text-muted-foreground">Sample releases, not a calendar.</p>
            <ul className="flex flex-col">
              {SAMPLES.map((sample) => {
                const when = sampleIn(settings, sample);
                return (
                  <li key={sample.key} className="flex flex-col gap-0.5 border-t border-hairline py-3 last:pb-0">
                    <span className="type-label text-muted-foreground tabular-nums">
                      {when.day} · {when.time} · {sample.currency}
                    </span>
                    <span className="type-body font-medium">{sample.name}</span>
                    <span className="type-body text-muted-foreground">{describe(settings, sample, when)}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <SaveBar scope="news" templateNote="Replaces your news rules with the template's. You can undo it." />

      <section aria-labelledby="releases" className="card-surface flex flex-col gap-2 p-5">
        <h2 id="releases" className="type-card-title">
          Releases
        </h2>
        <p className="type-label max-w-[70ch] text-muted-foreground">
          Chartemis knows these releases on the economic calendar by their names, never by the calendar&apos;s impact label. Turn on the ones you trade around and say what each does. When two
          apply at once, a session block wins over a window, and a window over a warning.
        </p>
        <ul>
          {NEWS_CATALOGUE.map((entry) => {
            const rule = news.releases.find((r) => r.key === entry.key);
            const own = issueFor(issues, `news:${entry.key}`);
            return (
              <li key={entry.key} className="flex flex-col gap-1.5 border-b border-border py-3 last:border-b-0">
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <Switch
                      id={`news-${entry.key}`}
                      checked={!!rule}
                      onCheckedChange={(on) => setRelease(entry.key, on ? startRule(entry.key) : null, on ? `${entry.label} on.` : `${entry.label}: no rule.`)}
                    />
                    <label htmlFor={`news-${entry.key}`} className="flex min-w-0 flex-1 flex-col sm:min-w-44 lg:w-64 lg:flex-none">
                      <span className="type-body">{entry.label}</span>
                      <span className="type-label text-muted-foreground">{entry.currencies.join(", ")}</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-11 sm:pl-0">
                    <span className="min-w-0 flex-1 sm:w-52 sm:flex-none">
                      <Pick
                        id={`news-mode-${entry.key}`}
                        label={`${entry.label}: rule`}
                        value={rule?.mode ?? ""}
                        options={MODES}
                        disabled={!rule}
                        onChange={(mode) =>
                          rule &&
                          setRelease(
                            entry.key,
                            { mode, minutes: mode === "window" ? (rule.minutes ?? template?.releases.find((r) => r.mode === "window")?.minutes ?? 15) : null },
                            `${entry.label}: ${MODES.find((m) => m.value === mode)!.label.toLowerCase()}.`,
                          )
                        }
                      />
                    </span>
                    {rule?.mode === "window" ? (
                      <span className="flex items-center gap-1">
                        <span aria-hidden className="type-body text-muted-foreground">
                          ±
                        </span>
                        <NumberInput
                          label={`${entry.label}: minutes either side`}
                          step={1}
                          min={1}
                          value={rule.minutes}
                          invalid={own.length > 0}
                          describedBy={`news-${entry.key}-issues`}
                          onCommit={(v) => setRelease(entry.key, { minutes: v }, `${entry.label}: ±${v} min.`)}
                          suffix="min"
                        />
                      </span>
                    ) : null}
                  </div>
                </div>
                <Issues id={`news-${entry.key}-issues`} messages={own} />
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="news-orders" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="news-orders" className="type-card-title">
          Pending orders and late releases
        </h2>
        <div data-tap-group className="flex flex-wrap items-center gap-2">
          <Switch
            id="cancel-lead"
            checked={news.cancelPendingMinutesBefore !== null}
            onCheckedChange={(on) => {
              set((n) => ({ ...n, cancelPendingMinutesBefore: on ? (templateLead ?? 15) : null }), on ? "Cancel limits before releases on." : "Cancel limits rule off.");
              if (on) focusSoon("cancel-lead-input");
            }}
          />
          <label htmlFor="cancel-lead" className="type-body">
            Cancel unfilled limit orders
          </label>
          <NumberInput
            id="cancel-lead-input"
            label="Minutes before a release you block"
            step={1}
            min={0}
            value={news.cancelPendingMinutesBefore}
            disabled={news.cancelPendingMinutesBefore === null}
            invalid={issueFor(issues, "news.cancel").length > 0}
            describedBy="cancel-issues"
            onCommit={(v) => set((n) => ({ ...n, cancelPendingMinutesBefore: v }), `Cancel limits ${v} min before.`)}
            suffix="min before a release you block or keep entries away from"
          />
        </div>
        <p className="type-label -mt-1 text-muted-foreground sm:pl-12">Or at the blocked session&apos;s start, if that is earlier. Warnings never cancel anything.</p>
        <Issues id="cancel-issues" messages={issueFor(issues, "news.cancel")} />
        <div className="flex flex-col gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <Switch
              id="late-release"
              checked={late !== null}
              disabled={late === null && firstLate() === null}
              onCheckedChange={(on) => set((n) => ({ ...n, lateRelease: on ? firstLate() : null }), on ? "Late-release rule on." : "Late-release rule off.")}
            />
            <label htmlFor="late-release" className="type-body">
              A session-blocking release at or after the start of
            </label>
            <span className="w-40">
              <Pick
                id="late-from"
                label="From the start of"
                value={late?.fromSessionId ?? ""}
                options={sessionOptions}
                disabled={!late}
                onChange={(v) => late && set((n) => ({ ...n, lateRelease: { ...late, fromSessionId: v } }), "Late-release rule changed.")}
              />
            </span>
            <span className="type-body">blocks</span>
            <span className="w-40">
              <Pick
                id="late-blocks"
                label="Blocks"
                value={late?.blocksSessionId ?? ""}
                options={entrySessions}
                disabled={!late}
                onChange={(v) => late && set((n) => ({ ...n, lateRelease: { ...late, blocksSessionId: v } }), "Late-release rule changed.")}
              />
            </span>
          </span>
          <p className="type-label max-w-[70ch] text-muted-foreground sm:pl-12">
            For a release after your main session has closed, or in a quiet spell before the next one. Otherwise a blocking release blocks the session it falls in, when that session allows
            entries. {sessionOptions.length ? "" : "Add your sessions first, under Sessions & windows."}
          </p>
          <Issues id="late-issues" messages={issueFor(issues, "news.late")} />
        </div>
      </section>

      <section aria-labelledby="news-sample" className="card-surface flex flex-col gap-3 p-5">
        <h2 id="news-sample" className="type-card-title">
          What your rules do <span className="type-label text-muted-foreground">· sample releases, in your time</span>
        </h2>
        <ul className="flex flex-col">
          {SAMPLES.map((sample) => {
            const when = sampleIn(settings, sample);
            return (
              <li key={sample.key} className="grid grid-cols-1 gap-1 border-b border-border py-2 last:border-b-0 sm:grid-cols-[17rem_1fr]">
                <span className="type-body">
                  <span className="tabular-nums">
                    {when.day} {when.time}
                  </span>{" "}
                  {sample.currency} {sample.name}
                </span>
                <span className="type-body text-muted-foreground">{describe(settings, sample, when)}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
